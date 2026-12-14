import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, FolderPlus, RefreshCw, Search } from 'lucide-react';
import { AddFolderModal } from './components/AddFolderModal';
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
  WatchedFolder,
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
  const [isAddFolderOpen, setIsAddFolderOpen] = useState(false);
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
      setDatabase(loaded);
      setViewMode(loaded.settings.defaultViewMode ?? 'grid');
      const firstProject = loaded.projects.find((p) => !p.isArchived) ?? loaded.projects[0] ?? null;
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

  const counts = useMemo(() => {
    const activeProjects = database.projects.filter((p) => !p.isArchived);
    const byCategory: Record<string, number> = {};
    for (const cat of database.categories) {
      byCategory[cat.id] = 0;
    }
    for (const p of activeProjects) {
      if (p.categoryId && byCategory[p.categoryId] !== undefined) {
        byCategory[p.categoryId] += 1;
      }
    }
    return {
      all: activeProjects.length,
      favorites: activeProjects.filter((p) => p.isFavorite).length,
      recent: activeProjects.filter((p) => p.lastOpenedAt !== null).length,
      archived: database.projects.filter((p) => p.isArchived).length,
      byCategory,
    };
  }, [database.projects, database.categories]);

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
      case 'category':
        return categoryMap.get(filterSelection.categoryId)?.name ?? 'Category';
    }
  }, [filterSelection, categoryMap]);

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
          message: `No preview file is linked for ${project.displayName}. Use Generate Preview once connected to the Electron FL Studio bridge.`,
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

  const handleScanFolders = async () => {
    const folderPaths = database.watchedFolders.map((f) => f.path);
    const result = await electronBridge.scanWatchedFolders(folderPaths);
    showNotice({
      title: 'Folder Scan',
      message: result.message,
      channel: result.channel,
    });
  };

  const handleNativeFolderPicker = async () => {
    const result = await electronBridge.selectFolderDialog();
    if (result.ok && result.data) {
      const folder = result.data;
      setDatabase((prev) => ({
        ...prev,
        watchedFolders: [...prev.watchedFolders, folder],
      }));
      setIsAddFolderOpen(false);
    } else {
      showNotice({
        title: 'Electron Folder Dialog',
        message: result.message,
        channel: result.channel,
      });
    }
  };

  const handleConfirmAddFolder = (
    label: string,
    path: string,
    watchEnabled: boolean
  ) => {
    const newFolder: WatchedFolder = {
      id: `fld-${Date.now()}`,
      label,
      path,
      watchEnabled,
      lastScannedAt: null,
      projectCount: 0,
    };
    setDatabase((prev) => ({
      ...prev,
      watchedFolders: [...prev.watchedFolders, newFolder],
    }));
    showNotice({
      title: 'Folder Registered in Metadata',
      message: `Added "${path}" to local metadata. Run Scan inside the Electron desktop shell to index .flp files.`,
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

        {/* 2. Categories Sidebar */}
        <CategoriesSidebar
          categories={database.categories}
          selection={filterSelection}
          onSelect={handleSidebarSelect}
          counts={counts}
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
            onAddFolder={() => setIsAddFolderOpen(true)}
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
                    : database.projects.length === 0
                    ? 'No FL Studio projects indexed yet'
                    : 'No projects in this view'}
                </h2>
                <p className="text-[13px] text-[#6B7280] mt-1.5 max-w-md leading-relaxed">
                  {searchQuery
                    ? `No projects matched "${searchQuery}". Try adjusting or clearing your search query.`
                    : database.projects.length === 0
                    ? 'Add a Windows folder containing your .flp projects and run a scan through the Electron desktop bridge to populate your library.'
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
                        onClick={() => setIsAddFolderOpen(true)}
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

      {/* Modals & Electron IPC Notice */}
      <AddFolderModal
        isOpen={isAddFolderOpen}
        onClose={() => setIsAddFolderOpen(false)}
        onConfirmFolder={handleConfirmAddFolder}
        onRequestNativePicker={handleNativeFolderPicker}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={database.settings}
        watchedFolders={database.watchedFolders}
        isElectronRuntime={electronBridge.isElectronRuntime}
        onClose={() => setIsSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onAddFolderClick={() => {
          setIsSettingsOpen(false);
          setIsAddFolderOpen(true);
        }}
        onToggleFolderWatch={(folderId) =>
          setDatabase((prev) => ({
            ...prev,
            watchedFolders: prev.watchedFolders.map((f) =>
              f.id === folderId ? { ...f, watchEnabled: !f.watchEnabled } : f
            ),
          }))
        }
        onRemoveFolder={(folderId) =>
          setDatabase((prev) => ({
            ...prev,
            watchedFolders: prev.watchedFolders.filter((f) => f.id !== folderId),
          }))
        }
        onResetMetadata={handleClearMetadata}
      />

      <BridgeNoticeBanner
        notice={bridgeNotice}
        onDismiss={() => setBridgeNotice(null)}
      />
    </div>
  );
}
