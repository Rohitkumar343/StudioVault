import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, FolderPlus, RefreshCw, Search } from 'lucide-react';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { BridgeNoticeBanner, type BridgeNotice } from './components/BridgeNoticeBanner';
import { CategoriesSidebar } from './components/CategoriesSidebar';
import { LeftIconRail } from './components/LeftIconRail';
import { LibraryToolbar } from './components/LibraryToolbar';
import { ProjectCard } from './components/ProjectCard';
import { ProjectContextMenu } from './components/ProjectContextMenu';
import { ProjectInspector } from './components/ProjectInspector';
import { ProjectListRow } from './components/ProjectListRow';
import { SettingsModal } from './components/SettingsModal';
import { INITIAL_DATABASE } from './data/initialDatabase';
import { audioEngine } from './services/audioEngine';
import { electronBridge } from './services/electronBridge';
import {
  buildProjectsFromFileList,
  collectFilesFromDirectoryHandle,
  type DirectoryHandleLike,
  type ScannedFolderBundle,
} from './services/folderScanner';
import {
  clearStudioVaultDatabase,
  loadStudioVaultDatabase,
  saveStudioVaultDatabase,
} from './services/storageService';
import type {
  AppSettings,
  AudioPlaybackState,
  CategoryColorToken,
  FlProject,
  LibraryFilterSelection,
  PrimaryRailSection,
  ProjectCategory,
  SortField,
  StudioVaultDatabase,
  ViewMode,
} from './types/project';

interface ContextMenuState {
  projectId: string;
  x: number;
  y: number;
}

export default function App() {
  const [database, setDatabase] = useState<StudioVaultDatabase>(() =>
    structuredClone(INITIAL_DATABASE)
  );
  const [isHydrated, setIsHydrated] = useState(false);

  const [railSection, setRailSection] = useState<PrimaryRailSection>('library');
  const [filterSelection, setFilterSelection] = useState<LibraryFilterSelection>({
    type: 'all',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortField, setSortField] = useState<SortField>('modifiedAt');

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [bridgeNotice, setBridgeNotice] = useState<BridgeNotice | null>(null);

  const [playback, setPlayback] = useState<AudioPlaybackState>({
    activeProjectId: null,
    isPlaying: false,
    currentTimeSeconds: 0,
    durationSeconds: 0,
    volume: 0.78,
    isMuted: false,
    isShuffle: false,
    isRepeat: false,
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const directoryHandlesRef = useRef<Map<string, DirectoryHandleLike>>(new Map());
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((notice: Omit<BridgeNotice, 'id'>) => {
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setBridgeNotice({ ...notice, id: String(Date.now()) });
    noticeTimerRef.current = window.setTimeout(() => {
      setBridgeNotice(null);
    }, 5200);
  }, []);

  // Load persisted local JSON metadata on mount
  useEffect(() => {
    let active = true;
    loadStudioVaultDatabase().then((loaded) => {
      if (!active) return;
      // Clear ephemeral browser blob URLs that do not persist across page reloads
      const sanitizedProjects = loaded.projects.map((p) =>
        p.previewFilePath?.startsWith('blob:')
          ? { ...p, hasAudioPreview: false, previewFilePath: null }
          : p
      );
      const cleanDb: StudioVaultDatabase = {
        ...loaded,
        projects: sanitizedProjects,
      };
      setDatabase(cleanDb);
      setViewMode(cleanDb.settings.defaultViewMode ?? 'grid');

      const firstProject =
        cleanDb.projects.find((p) => !p.isArchived) ?? cleanDb.projects[0] ?? null;
      setSelectedProjectId(firstProject ? firstProject.id : null);
      if (firstProject && firstProject.hasAudioPreview && firstProject.previewFilePath) {
        audioEngine.loadSource(firstProject.previewFilePath);
        setPlayback((prev) => ({
          ...prev,
          activeProjectId: firstProject.id,
          durationSeconds: firstProject.previewDurationSeconds || 0,
          currentTimeSeconds: 0,
        }));
      }
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Save metadata changes automatically
  useEffect(() => {
    if (!isHydrated) return;
    void saveStudioVaultDatabase(database);
  }, [database, isHydrated]);

  // Ctrl+K / Cmd+K search shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const categoryMap = useMemo(() => {
    const map = new Map<string, ProjectCategory>();
    for (const cat of database.categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [database.categories]);

  const folderMap = useMemo(() => {
    const map = new Map<string, (typeof database.watchedFolders)[number]>();
    for (const folder of database.watchedFolders) {
      map.set(folder.id, folder);
    }
    return map;
  }, [database.watchedFolders]);

  const counts = useMemo(() => {
    const activeProjects = database.projects.filter((p) => !p.isArchived);
    const byCategory: Record<string, number> = {};
    for (const cat of database.categories) {
      byCategory[cat.id] = 0;
    }
    const byFolder: Record<string, number> = {};
    for (const f of database.watchedFolders) {
      byFolder[f.id] = 0;
    }
    for (const p of activeProjects) {
      if (p.categoryId && byCategory[p.categoryId] !== undefined) {
        byCategory[p.categoryId] += 1;
      }
      if (p.folderId && byFolder[p.folderId] !== undefined) {
        byFolder[p.folderId] += 1;
      }
    }
    return {
      all: activeProjects.length,
      favorites: activeProjects.filter((p) => p.isFavorite).length,
      recent: activeProjects.filter((p) => p.lastOpenedAt !== null).length,
      archived: database.projects.filter((p) => p.isArchived).length,
      byCategory,
      byFolder,
    };
  }, [database.projects, database.categories, database.watchedFolders]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = database.projects.filter((project) => {
      if (filterSelection.type === 'archived') {
        if (!project.isArchived) return false;
      } else {
        if (project.isArchived) return false;
        if (filterSelection.type === 'favorites' && !project.isFavorite) return false;
        if (filterSelection.type === 'recent' && !project.lastOpenedAt) return false;
        if (
          filterSelection.type === 'folder' &&
          project.folderId !== filterSelection.folderId
        ) {
          return false;
        }
        if (
          filterSelection.type === 'category' &&
          project.categoryId !== filterSelection.categoryId
        ) {
          return false;
        }
      }

      if (!q) return true;
      const catName = project.categoryId
        ? categoryMap.get(project.categoryId)?.name.toLowerCase() ?? ''
        : '';
      return (
        project.displayName.toLowerCase().includes(q) ||
        project.filePath.toLowerCase().includes(q) ||
        project.musicalKey.toLowerCase().includes(q) ||
        String(project.bpm).includes(q) ||
        catName.includes(q) ||
        project.tags.some((t) => t.toLowerCase().includes(q)) ||
        project.notes.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortField === 'displayName') {
        return a.displayName.localeCompare(b.displayName);
      }
      if (sortField === 'bpm') {
        return b.bpm - a.bpm;
      }
      if (sortField === 'timeSpentMinutes') {
        return b.timeSpentMinutes - a.timeSpentMinutes;
      }
      const dateA = new Date(
        filterSelection.type === 'recent' && a.lastOpenedAt ? a.lastOpenedAt : a.modifiedAt
      ).getTime();
      const dateB = new Date(
        filterSelection.type === 'recent' && b.lastOpenedAt ? b.lastOpenedAt : b.modifiedAt
      ).getTime();
      return dateB - dateA;
    });
  }, [database.projects, filterSelection, searchQuery, sortField, categoryMap]);

  const viewTitle = useMemo(() => {
    switch (filterSelection.type) {
      case 'all':
        return 'All Projects';
      case 'favorites':
        return 'Favorites';
      case 'recent':
        return 'Recent Projects';
      case 'archived':
        return 'Archived Projects';
      case 'folder':
        return folderMap.get(filterSelection.folderId)?.label ?? 'Folder';
      case 'category':
        return categoryMap.get(filterSelection.categoryId)?.name ?? 'Category';
    }
  }, [filterSelection, categoryMap, folderMap]);

  const selectedProject = useMemo(
    () => database.projects.find((p) => p.id === selectedProjectId) ?? null,
    [database.projects, selectedProjectId]
  );

  const activeAudioProject = useMemo(
    () => database.projects.find((p) => p.id === playback.activeProjectId) ?? null,
    [database.projects, playback.activeProjectId]
  );

  const contextMenuProject = useMemo(
    () =>
      contextMenu
        ? database.projects.find((p) => p.id === contextMenu.projectId) ?? null
        : null,
    [database.projects, contextMenu]
  );

  // Playback wiring
  const startPlaybackForProject = useCallback(
    async (project: FlProject) => {
      if (!project.hasAudioPreview || !project.previewFilePath) {
        showNotice({
          title: 'No Audio Preview Available',
          message: `No preview file is linked for ${project.displayName}. Place a matching .mp3/.wav in the same folder or use Generate Preview in Electron.`,
        });
        return;
      }
      audioEngine.loadSource(project.previewFilePath);
      audioEngine.setVolume(playback.volume, playback.isMuted);
      const started = await audioEngine.play();
      setPlayback((prev) => ({
        ...prev,
        activeProjectId: project.id,
        isPlaying: started,
        currentTimeSeconds: 0,
        durationSeconds: project.previewDurationSeconds || 0,
      }));
    },
    [playback.volume, playback.isMuted, showNotice]
  );

  const handleTogglePlay = useCallback(async () => {
    if (!activeAudioProject) return;
    if (playback.isPlaying) {
      audioEngine.pause();
      setPlayback((prev) => ({ ...prev, isPlaying: false }));
    } else {
      audioEngine.loadSource(activeAudioProject.previewFilePath);
      audioEngine.setVolume(playback.volume, playback.isMuted);
      const started = await audioEngine.play();
      setPlayback((prev) => ({ ...prev, isPlaying: started }));
    }
  }, [activeAudioProject, playback.isPlaying, playback.volume, playback.isMuted]);

  const handleCardPlayToggle = useCallback(
    (project: FlProject, e: React.MouseEvent) => {
      e.stopPropagation();
      if (playback.activeProjectId === project.id) {
        void handleTogglePlay();
      } else {
        void startPlaybackForProject(project);
      }
    },
    [playback.activeProjectId, handleTogglePlay, startPlaybackForProject]
  );

  const playAdjacentTrack = useCallback(
    (direction: 1 | -1) => {
      const playable = filteredProjects.filter(
        (p) => p.hasAudioPreview && Boolean(p.previewFilePath)
      );
      const pool =
        playable.length > 0
          ? playable
          : database.projects.filter(
              (p) => p.hasAudioPreview && Boolean(p.previewFilePath)
            );
      if (pool.length === 0) return;

      const currentIdx = pool.findIndex((p) => p.id === playback.activeProjectId);
      let nextIdx: number;
      if (playback.isShuffle && pool.length > 1) {
        nextIdx = Math.floor(Math.random() * pool.length);
        if (nextIdx === currentIdx) {
          nextIdx = (currentIdx + 1) % pool.length;
        }
      } else {
        nextIdx =
          currentIdx === -1
            ? 0
            : (currentIdx + direction + pool.length) % pool.length;
      }
      void startPlaybackForProject(pool[nextIdx]);
    },
    [
      filteredProjects,
      database.projects,
      playback.activeProjectId,
      playback.isShuffle,
      startPlaybackForProject,
    ]
  );

  useEffect(() => {
    audioEngine.configureCallbacks(
      (currentTimeSeconds, durationSeconds) => {
        setPlayback((prev) => ({
          ...prev,
          currentTimeSeconds,
          durationSeconds: durationSeconds > 0 ? durationSeconds : prev.durationSeconds,
        }));
      },
      () => {
        if (playback.isRepeat && activeAudioProject) {
          void startPlaybackForProject(activeAudioProject);
        } else {
          setPlayback((prev) => ({ ...prev, isPlaying: false }));
        }
      },
      (errorMessage) => {
        setPlayback((prev) => ({ ...prev, isPlaying: false }));
        showNotice({
          title: 'Audio Playback Unavailable',
          message: errorMessage,
        });
      }
    );
  }, [playback.isRepeat, activeAudioProject, startPlaybackForProject, showNotice]);

  // Apply scanned folder bundle into state & select folder in sidebar
  const applyScannedFolder = useCallback(
    (bundle: ScannedFolderBundle) => {
      setDatabase((prev) => {
        const existingFolder = prev.watchedFolders.find(
          (f) =>
            f.id === bundle.folder.id ||
            f.path.toLowerCase() === bundle.folder.path.toLowerCase()
        );
        const targetFolderId = existingFolder?.id ?? bundle.folder.id;

        const normalizedFolder = {
          ...bundle.folder,
          id: targetFolderId,
        };

        const normalizedProjects = bundle.projects.map((p) => ({
          ...p,
          folderId: targetFolderId,
        }));

        // Preserve user metadata (category, tags, notes, favorite, bpm if edited) on re-scan
        const existingByPath = new Map(
          prev.projects.map((p) => [p.filePath.toLowerCase(), p])
        );
        const mergedFolderProjects = normalizedProjects.map((incoming) => {
          const match = existingByPath.get(incoming.filePath.toLowerCase());
          if (!match) return incoming;
          return {
            ...match,
            modifiedAt: incoming.modifiedAt,
            bpm: match.bpm > 0 ? match.bpm : incoming.bpm,
            hasAudioPreview: incoming.hasAudioPreview || match.hasAudioPreview,
            previewFilePath: incoming.previewFilePath ?? match.previewFilePath,
          };
        });

        const otherProjects = prev.projects.filter(
          (p) => p.folderId !== targetFolderId
        );

        const nextFolders = existingFolder
          ? prev.watchedFolders.map((f) =>
              f.id === targetFolderId ? normalizedFolder : f
            )
          : [...prev.watchedFolders, normalizedFolder];

        return {
          ...prev,
          watchedFolders: nextFolders,
          projects: [...otherProjects, ...mergedFolderProjects],
        };
      });

      setFilterSelection({ type: 'folder', folderId: bundle.folder.id });
      setRailSection('library');

      if (bundle.projects.length > 0) {
        setSelectedProjectId(bundle.projects[0].id);
        setInspectorOpen(true);
        showNotice({
          title: 'Folder Added',
          message: `Added "${bundle.folder.label}" and indexed ${bundle.projects.length} FL Studio ${
            bundle.projects.length === 1 ? 'project' : 'projects'
          }.`,
        });
      } else {
        showNotice({
          title: 'Folder Added',
          message: `Added "${bundle.folder.label}". No .flp files were found inside this folder.`,
        });
      }
    },
    [showNotice]
  );

  // Open OS Folder Selection Dialog Box directly
  const handleAddFolderDialog = useCallback(async () => {
    if (electronBridge.isElectronRuntime) {
      const result = await electronBridge.selectFolderDialog();
      if (result.ok && result.data) {
        const picked = result.data;
        setDatabase((prev) => ({
          ...prev,
          watchedFolders: [...prev.watchedFolders, picked],
        }));
        setFilterSelection({ type: 'folder', folderId: picked.id });
      }
      return;
    }

    const win = window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandleLike>;
    };

    // Use native File System Access API directly when top-level window (e.g. localhost)
    if (window.self === window.top && typeof win.showDirectoryPicker === 'function') {
      try {
        const dirHandle = await win.showDirectoryPicker({ mode: 'read' });
        const folderId = `fld-${Date.now()}`;
        directoryHandlesRef.current.set(folderId, dirHandle);
        const files = await collectFilesFromDirectoryHandle(dirHandle);
        const bundle = await buildProjectsFromFileList(files, folderId, dirHandle.name);
        if (bundle) {
          applyScannedFolder(bundle);
        } else {
          // Empty folder selected via showDirectoryPicker
          const emptyFolder = {
            id: folderId,
            label: dirHandle.name,
            path: dirHandle.name,
            watchEnabled: true,
            lastScannedAt: new Date().toISOString(),
            projectCount: 0,
          };
          setDatabase((prev) => ({
            ...prev,
            watchedFolders: [...prev.watchedFolders, emptyFolder],
          }));
          setFilterSelection({ type: 'folder', folderId });
          showNotice({
            title: 'Folder Added',
            message: `Added "${dirHandle.name}". This folder is currently empty.`,
          });
        }
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
        // Fallback to directory file input if blocked
      }
    }

    // Standard OS directory chooser input (works reliably inside iframes and all desktop browsers)
    if (folderInputRef.current) {
      folderInputRef.current.value = '';
      folderInputRef.current.click();
    }
  }, [applyScannedFolder, showNotice]);

  const handleFolderInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    const firstRel = files[0].webkitRelativePath || '';
    const folderLabel = firstRel.includes('/') ? firstRel.split('/')[0] : 'Selected Folder';

    const existing = database.watchedFolders.find(
      (f) => f.label.toLowerCase() === folderLabel.toLowerCase()
    );
    const bundle = await buildProjectsFromFileList(
      files,
      existing?.id,
      folderLabel
    );
    if (bundle) {
      applyScannedFolder(bundle);
    }
  };

  // Scan button handler
  const handleScanFolders = async () => {
    if (electronBridge.isElectronRuntime) {
      const folderPaths = database.watchedFolders.map((f) => f.path);
      const result = await electronBridge.scanWatchedFolders(folderPaths);
      showNotice({
        title: 'Folder Scan',
        message: result.message,
        channel: result.channel,
      });
      return;
    }

    if (directoryHandlesRef.current.size > 0) {
      let totalFound = 0;
      for (const [folderId, dirHandle] of directoryHandlesRef.current.entries()) {
        const files = await collectFilesFromDirectoryHandle(dirHandle);
        const bundle = await buildProjectsFromFileList(files, folderId, dirHandle.name);
        if (bundle) {
          totalFound += bundle.projects.length;
          applyScannedFolder(bundle);
        }
      }
      showNotice({
        title: 'Scan Complete',
        message: `Scanned connected folders and found ${totalFound} FL Studio ${
          totalFound === 1 ? 'project' : 'projects'
        }.`,
      });
      return;
    }

    // Prompt folder picker directly if no directory handle is currently active in browser
    void handleAddFolderDialog();
  };

  const handleRemoveFolder = (folderId: string) => {
    directoryHandlesRef.current.delete(folderId);
    setDatabase((prev) => ({
      ...prev,
      watchedFolders: prev.watchedFolders.filter((f) => f.id !== folderId),
      projects: prev.projects.filter((p) => p.folderId !== folderId),
    }));
    if (filterSelection.type === 'folder' && filterSelection.folderId === folderId) {
      setFilterSelection({ type: 'all' });
    }
    if (selectedProject && selectedProject.folderId === folderId) {
      setSelectedProjectId(null);
    }
  };

  // Rail & Sidebar Navigation Handlers
  const handleSelectRailSection = (section: PrimaryRailSection) => {
    if (section === 'settings') {
      setIsSettingsOpen(true);
      return;
    }
    setRailSection(section);
    if (section === 'library') {
      setFilterSelection({ type: 'all' });
    } else if (section === 'archive') {
      setFilterSelection({ type: 'archived' });
    } else if (section === 'favorites') {
      setFilterSelection({ type: 'favorites' });
    }
  };

  const handleSidebarSelect = (selection: LibraryFilterSelection) => {
    setFilterSelection(selection);
    if (selection.type === 'archived') {
      setRailSection('archive');
    } else if (selection.type === 'favorites') {
      setRailSection('favorites');
    } else {
      setRailSection('library');
    }
  };

  // Category CRUD Handlers
  const handleAddCategory = (name: string, color: CategoryColorToken) => {
    const newCat: ProjectCategory = {
      id: `cat-${Date.now()}`,
      name,
      color,
      createdAt: new Date().toISOString(),
    };
    setDatabase((prev) => ({
      ...prev,
      categories: [...prev.categories, newCat],
    }));
  };

  const handleUpdateCategory = (
    categoryId: string,
    name: string,
    color: CategoryColorToken
  ) => {
    setDatabase((prev) => ({
      ...prev,
      categories: prev.categories.map((cat) =>
        cat.id === categoryId ? { ...cat, name, color } : cat
      ),
    }));
  };

  const handleDeleteCategory = (categoryId: string) => {
    setDatabase((prev) => ({
      ...prev,
      categories: prev.categories.filter((cat) => cat.id !== categoryId),
      projects: prev.projects.map((p) =>
        p.categoryId === categoryId ? { ...p, categoryId: null } : p
      ),
    }));
    if (
      filterSelection.type === 'category' &&
      filterSelection.categoryId === categoryId
    ) {
      setFilterSelection({ type: 'all' });
    }
  };

  // Project Metadata Mutations
  const handleUpdateProject = (projectId: string, updates: Partial<FlProject>) => {
    setDatabase((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, ...updates } : p
      ),
    }));
  };

  const handleToggleFavorite = (projectId: string) => {
    setDatabase((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, isFavorite: !p.isFavorite } : p
      ),
    }));
  };

  const handleToggleArchive = (projectId: string) => {
    setDatabase((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, isArchived: !p.isArchived } : p
      ),
    }));
  };

  const handleRemoveProject = (projectId: string) => {
    setDatabase((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== projectId),
    }));
    if (selectedProjectId === projectId) {
      setSelectedProjectId(null);
    }
  };

  // Electron-Ready Bridge Actions
  const handleOpenInFlStudio = async (project: FlProject) => {
    const result = await electronBridge.openInFLStudio(
      project.filePath,
      database.settings.flStudioExecutablePath
    );
    showNotice({
      title: 'Open in FL Studio',
      message: result.message,
      channel: result.channel,
    });
  };

  const handleRevealInExplorer = async (project: FlProject) => {
    const result = await electronBridge.revealInExplorer(project.filePath);
    showNotice({
      title: 'Reveal in Explorer',
      message: result.message,
      channel: result.channel,
    });
  };

  const handleGeneratePreview = async (project: FlProject) => {
    const result = await electronBridge.renderAudioPreview(
      project.id,
      project.filePath,
      database.settings.previewOutputDirectory
    );
    showNotice({
      title: 'Generate Audio Preview',
      message: result.message,
      channel: result.channel,
    });
  };

  const handleArchiveAsZip = async (project: FlProject) => {
    const result = await electronBridge.archiveProjectAsZip(
      project.id,
      project.filePath,
      database.settings.archiveOutputDirectory
    );
    showNotice({
      title: 'Archive as ZIP',
      message: result.message,
      channel: result.channel,
    });
  };

  const handleSaveSettings = (nextSettings: AppSettings) => {
    setDatabase((prev) => ({ ...prev, settings: nextSettings }));
    void electronBridge.setFilesystemWatcher(
      nextSettings.watchFileSystemChanges,
      database.watchedFolders.filter((f) => f.watchEnabled).map((f) => f.path)
    );
  };

  const handleClearMetadata = async () => {
    const fresh = await clearStudioVaultDatabase();
    directoryHandlesRef.current.clear();
    audioEngine.pause();
    audioEngine.loadSource(null);
    setDatabase(fresh);
    setFilterSelection({ type: 'all' });
    setRailSection('library');
    setSelectedProjectId(null);
    setPlayback((prev) => ({
      ...prev,
      activeProjectId: null,
      isPlaying: false,
      currentTimeSeconds: 0,
      durationSeconds: 0,
    }));
    setIsSettingsOpen(false);
    showNotice({
      title: 'Local Metadata Cleared',
      message: 'All locally cached project metadata, categories, and folder entries have been cleared.',
    });
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0C10] text-[#F3F4F6] overflow-hidden">
      {/* Hidden native OS directory picker input */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        onChange={handleFolderInputChange}
        className="hidden"
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
      />

      {/* Top Desktop Header Bar */}
      <header className="h-14 shrink-0 bg-[#101116] border-b border-[#1E202B] px-4 flex items-center justify-between select-none">
        <div className="flex items-center gap-3">
          {/* StudioVault Logo Mark */}
          <div className="w-8 h-8 rounded-lg bg-[#221A3B] border border-[#8B5CF6]/40 flex items-center justify-center">
            <div className="flex items-end gap-[2.5px] h-4" aria-hidden="true">
              <span className="w-[2.5px] h-2 rounded-full bg-[#A78BFA]" />
              <span className="w-[2.5px] h-4 rounded-full bg-[#8B5CF6]" />
              <span className="w-[2.5px] h-3 rounded-full bg-[#C4B5FD]" />
              <span className="w-[2.5px] h-2 rounded-full bg-[#8B5CF6]" />
            </div>
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-bold tracking-tight text-[#F9FAFB]">
              StudioVault
            </div>
            <div className="text-[11px] text-[#6B7280]">Music Project Manager</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => searchInputRef.current?.focus()}
            title="Focus search (Ctrl+K)"
            aria-label="Focus search"
            className="w-8 h-8 rounded-lg text-[#8C92A4] hover:text-[#F3F4F6] hover:bg-[#191B24] flex items-center justify-center transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>

          {selectedProject && !inspectorOpen && (
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-[#181A24] hover:bg-[#202331] border border-[#262938] text-[12px] font-medium text-[#D1D5DB] transition-colors"
            >
              Show Inspector
            </button>
          )}
        </div>
      </header>

      {/* Main Three-Panel Workspace (+ Inspector) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* 1. Narrow Left Icon Sidebar */}
        <LeftIconRail
          activeSection={railSection}
          onSelectSection={handleSelectRailSection}
        />

        {/* 2. Categories & Folders Sidebar */}
        <CategoriesSidebar
          categories={database.categories}
          watchedFolders={database.watchedFolders}
          selection={filterSelection}
          onSelect={handleSidebarSelect}
          counts={counts}
          onAddFolder={handleAddFolderDialog}
          onRemoveFolder={handleRemoveFolder}
          onAddCategory={handleAddCategory}
          onUpdateCategory={handleUpdateCategory}
          onDeleteCategory={handleDeleteCategory}
        />

        {/* 3. Main Project Library */}
        <main className="flex-1 flex flex-col min-w-0 bg-[#0D0E13] overflow-hidden">
          <LibraryToolbar
            title={viewTitle}
            projectCount={filteredProjects.length}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchInputRef={searchInputRef}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            sortField={sortField}
            onSortFieldChange={setSortField}
            onAddFolder={handleAddFolderDialog}
            onScanFolders={handleScanFolders}
          />

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {filteredProjects.length === 0 ? (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-6">
                <div className="w-12 h-12 rounded-2xl bg-[#161821] border border-[#232634] flex items-center justify-center text-[#8B5CF6] mb-3.5">
                  <FolderOpen className="w-6 h-6" />
                </div>
                <h2 className="text-[16px] font-semibold text-[#F3F4F6]">
                  {searchQuery
                    ? 'No matching projects'
                    : filterSelection.type === 'folder'
                    ? 'No .flp projects in this folder'
                    : database.projects.length === 0
                    ? 'No FL Studio projects indexed yet'
                    : 'No projects in this view'}
                </h2>
                <p className="text-[13px] text-[#6B7280] mt-1.5 max-w-md leading-relaxed">
                  {searchQuery
                    ? `No projects matched "${searchQuery}". Try adjusting or clearing your search query.`
                    : filterSelection.type === 'folder'
                    ? 'This folder does not contain any .flp project files yet.'
                    : database.projects.length === 0
                    ? 'Click Add Folder to open the folder dialog and select a directory containing your FL Studio (.flp) projects.'
                    : 'There are currently no projects assigned to this filter.'}
                </p>

                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-4 px-4 py-2 rounded-lg bg-[#1A1C27] hover:bg-[#232635] border border-[#282C3C] text-[12px] font-medium text-[#E5E7EB]"
                  >
                    Clear Search
                  </button>
                ) : (
                  database.projects.length === 0 && (
                    <div className="mt-5 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleAddFolderDialog}
                        className="h-9 px-4 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-[13px] font-semibold text-white inline-flex items-center gap-2 transition-colors"
                      >
                        <FolderPlus className="w-4 h-4" />
                        <span>Add Folder</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleScanFolders}
                        className="h-9 px-4 rounded-lg bg-[#171923] hover:bg-[#1E212E] border border-[#262938] text-[13px] font-medium text-[#E5E7EB] inline-flex items-center gap-2 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#9CA3AF]" />
                        <span>Scan</span>
                      </button>
                    </div>
                  )
                )}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    category={
                      project.categoryId
                        ? categoryMap.get(project.categoryId)
                        : undefined
                    }
                    isSelected={selectedProjectId === project.id && inspectorOpen}
                    isPlaying={
                      playback.activeProjectId === project.id && playback.isPlaying
                    }
                    onSelect={() => {
                      setSelectedProjectId(project.id);
                      setInspectorOpen(true);
                    }}
                    onPlayToggle={(e) => handleCardPlayToggle(project, e)}
                    onOpenContextMenu={(e) =>
                      setContextMenu({
                        projectId: project.id,
                        x: e.clientX,
                        y: e.clientY,
                      })
                    }
                  />
                ))}
              </div>
            ) : (
              <div role="table" aria-label="Projects list" className="space-y-2">
                {filteredProjects.map((project) => (
                  <ProjectListRow
                    key={project.id}
                    project={project}
                    category={
                      project.categoryId
                        ? categoryMap.get(project.categoryId)
                        : undefined
                    }
                    isSelected={selectedProjectId === project.id && inspectorOpen}
                    isPlaying={
                      playback.activeProjectId === project.id && playback.isPlaying
                    }
                    onSelect={() => {
                      setSelectedProjectId(project.id);
                      setInspectorOpen(true);
                    }}
                    onPlayToggle={(e) => handleCardPlayToggle(project, e)}
                    onToggleFavorite={(e) => {
                      e.stopPropagation();
                      handleToggleFavorite(project.id);
                    }}
                    onOpenContextMenu={(e) =>
                      setContextMenu({
                        projectId: project.id,
                        x: e.clientX,
                        y: e.clientY,
                      })
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </main>

        {/* Right Project Inspector */}
        {inspectorOpen && selectedProject && (
          <ProjectInspector
            project={selectedProject}
            categories={database.categories}
            onClose={() => setInspectorOpen(false)}
            onUpdateProject={handleUpdateProject}
            onOpenInFlStudio={handleOpenInFlStudio}
            onRevealInExplorer={handleRevealInExplorer}
            onGeneratePreview={handleGeneratePreview}
            onArchiveAsZip={handleArchiveAsZip}
          />
        )}
      </div>

      {/* Persistent Bottom Audio Player */}
      <AudioPlayerBar
        project={activeAudioProject}
        playback={playback}
        onTogglePlay={() => void handleTogglePlay()}
        onSeek={(seconds) => {
          audioEngine.seek(seconds);
          setPlayback((prev) => ({ ...prev, currentTimeSeconds: seconds }));
        }}
        onNext={() => playAdjacentTrack(1)}
        onPrevious={() => playAdjacentTrack(-1)}
        onToggleShuffle={() =>
          setPlayback((prev) => ({ ...prev, isShuffle: !prev.isShuffle }))
        }
        onToggleRepeat={() =>
          setPlayback((prev) => ({ ...prev, isRepeat: !prev.isRepeat }))
        }
        onVolumeChange={(volume) => {
          audioEngine.setVolume(volume, false);
          setPlayback((prev) => ({ ...prev, volume, isMuted: false }));
        }}
        onToggleMute={() => {
          const nextMuted = !playback.isMuted;
          audioEngine.setVolume(playback.volume, nextMuted);
          setPlayback((prev) => ({ ...prev, isMuted: nextMuted }));
        }}
        onToggleFavorite={handleToggleFavorite}
        onInspectActiveProject={() => {
          if (activeAudioProject) {
            setSelectedProjectId(activeAudioProject.id);
            setInspectorOpen(true);
          }
        }}
      />

      {/* Context Menu */}
      {contextMenu && contextMenuProject && (
        <ProjectContextMenu
          project={contextMenuProject}
          categories={database.categories}
          position={{ x: contextMenu.x, y: contextMenu.y }}
          onClose={() => setContextMenu(null)}
          onOpenInFlStudio={handleOpenInFlStudio}
          onRevealInExplorer={handleRevealInExplorer}
          onPlayPreview={(p) => void startPlaybackForProject(p)}
          onGeneratePreview={handleGeneratePreview}
          onArchiveAsZip={handleArchiveAsZip}
          onToggleFavorite={handleToggleFavorite}
          onToggleArchive={handleToggleArchive}
          onAssignCategory={(projectId, categoryId) =>
            handleUpdateProject(projectId, { categoryId })
          }
          onRemoveProject={handleRemoveProject}
        />
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={database.settings}
        watchedFolders={database.watchedFolders}
        isElectronRuntime={electronBridge.isElectronRuntime}
        onClose={() => setIsSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onAddFolderClick={() => {
          setIsSettingsOpen(false);
          void handleAddFolderDialog();
        }}
        onToggleFolderWatch={(folderId) =>
          setDatabase((prev) => ({
            ...prev,
            watchedFolders: prev.watchedFolders.map((f) =>
              f.id === folderId ? { ...f, watchEnabled: !f.watchEnabled } : f
            ),
          }))
        }
        onRemoveFolder={handleRemoveFolder}
        onResetMetadata={handleClearMetadata}
      />

      <BridgeNoticeBanner
        notice={bridgeNotice}
        onDismiss={() => setBridgeNotice(null)}
      />
    </div>
  );
}
