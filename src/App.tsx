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
  buildCachedStatsMap,
  DEFAULT_FLP_SCAN_OPTIONS,
  extractFlpBpmLazy,
  finalizeScannedScope,
  isPathInsideFolder,
  mergeScanBatch,
  migrateBackupProjectsFromDatabase,
  normalizeFilePath,
  normalizePathKey,
  scanDirectoryHandleProgressive,
  type DirectoryHandleLike,
} from './services/folderScanner';
import {
  clearStudioVaultDatabase,
  loadStudioVaultDatabase,
  saveStudioVaultDatabase,
} from './services/storageService';
import type { PreviewProgressEvent } from './types/electron';
import type {
  AppSettings,
  AudioPlaybackState,
  CategoryColorToken,
  FlProject,
  FlProjectBackup,
  LibraryFilterSelection,
  PrimaryRailSection,
  ProjectCategory,
  ScanProgressState,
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
  const [bridgeNotice, setBridgeNotice] = useState<BridgeNotice | null>(null);
  const [scanProgress, setScanProgress] = useState<ScanProgressState>({
    isScanning: false,
    currentFolderLabel: '',
    inspectedFilesCount: 0,
    discoveredProjectsCount: 0,
  });
  const [previewGeneration, setPreviewGeneration] =
    useState<PreviewProgressEvent | null>(null);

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
  const directoryHandlesRef = useRef<Map<string, DirectoryHandleLike>>(new Map());
  const fileHandlesByPathRef = useRef<Map<string, File>>(new Map());
  const activeScanFolderKeysRef = useRef<Set<string>>(new Set());
  const lazyBpmCheckedRef = useRef<Set<string>>(new Set());
  const autoLaunchScanTriggeredRef = useRef(false);
  const activeElectronScanRef = useRef<{
    scannedFolders: WatchedFolder[];
    preScanPathKeys: Set<string>;
    focusFolderId?: string;
    silent?: boolean;
    skippedCount: number;
  } | null>(null);
  const latestDatabaseRef = useRef(database);
  latestDatabaseRef.current = database;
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
      const cleanDb = migrateBackupProjectsFromDatabase({
        ...loaded,
        projects: sanitizedProjects,
      });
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
      for (const f of database.watchedFolders) {
        if (p.folderId === f.id || isPathInsideFolder(p.filePath, f.path)) {
          byFolder[f.id] += 1;
        }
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
    const activeFolder =
      filterSelection.type === 'folder'
        ? folderMap.get(filterSelection.folderId)
        : undefined;

    const list = database.projects.filter((project) => {
      if (filterSelection.type === 'archived') {
        if (!project.isArchived) return false;
      } else {
        if (project.isArchived) return false;
        if (filterSelection.type === 'favorites' && !project.isFavorite) return false;
        if (filterSelection.type === 'recent' && !project.lastOpenedAt) return false;
        if (filterSelection.type === 'folder') {
          const matchesId = project.folderId === filterSelection.folderId;
          const matchesPath = activeFolder
            ? isPathInsideFolder(project.filePath, activeFolder.path)
            : false;
          if (!matchesId && !matchesPath) {
            return false;
          }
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

  const selectedProjectIdRef = useRef<string | null>(selectedProjectId);
  selectedProjectIdRef.current = selectedProjectId;

  const startElectronScan = useCallback(
    async (
      foldersToScan: WatchedFolder[],
      options?: { focusFolderId?: string; silent?: boolean }
    ) => {
      if (foldersToScan.length === 0) return;

      const unlockedFolders = foldersToScan.filter((f) => {
        const key = normalizePathKey(f.path);
        if (!key || activeScanFolderKeysRef.current.has(key)) return false;
        activeScanFolderKeysRef.current.add(key);
        return true;
      });
      if (unlockedFolders.length === 0) return;

      const preScanDb = latestDatabaseRef.current;
      const preScanPathKeys = new Set(
        preScanDb.projects.map((p) => normalizePathKey(p.filePath))
      );
      const cachedStats = buildCachedStatsMap(preScanDb);

      activeElectronScanRef.current = {
        scannedFolders: unlockedFolders,
        preScanPathKeys,
        focusFolderId: options?.focusFolderId,
        silent: options?.silent,
        skippedCount: 0,
      };

      if (!options?.silent) {
        setScanProgress({
          isScanning: true,
          currentFolderLabel:
            unlockedFolders.length === 1
              ? unlockedFolders[0].label
              : `${unlockedFolders.length} watched folders`,
          inspectedFilesCount: 0,
          discoveredProjectsCount: 0,
        });
      }

      const result = await electronBridge.scanWatchedFolders(
        unlockedFolders,
        cachedStats,
        DEFAULT_FLP_SCAN_OPTIONS
      );

      if (!result.ok) {
        for (const f of unlockedFolders) {
          activeScanFolderKeysRef.current.delete(normalizePathKey(f.path));
        }
        activeElectronScanRef.current = null;
        setScanProgress({
          isScanning: false,
          currentFolderLabel: '',
          inspectedFilesCount: 0,
          discoveredProjectsCount: 0,
        });
        if (!options?.silent) {
          showNotice({
            title: 'Folder Scan',
            message: result.message,
            channel: result.channel,
          });
        }
      }
    },
    [showNotice]
  );

  // Subscribe to progressive worker-thread scan batches & debounced watcher events in Electron
  useEffect(() => {
    if (!electronBridge.isElectronRuntime) return;

    const unsubProgress = electronBridge.onScanProgress((event) => {
      if (activeElectronScanRef.current?.silent) return;
      setScanProgress((prev) => ({
        ...prev,
        isScanning: true,
        currentFolderLabel: event.currentFolderLabel || prev.currentFolderLabel,
        inspectedFilesCount: event.inspectedFilesCount,
        discoveredProjectsCount: event.discoveredProjectsCount,
      }));
    });

    const unsubBatch = electronBridge.onScanBatch((event) => {
      const scanCtx = activeElectronScanRef.current;
      if (scanCtx) {
        scanCtx.skippedCount = event.skippedCount;
      }

      const nextDb = mergeScanBatch(
        latestDatabaseRef.current,
        event.projects,
        event.backups
      );
      latestDatabaseRef.current = nextDb;
      setDatabase(nextDb);

      if (!selectedProjectIdRef.current && nextDb.projects.length > 0) {
        const first =
          nextDb.projects.find((p) => !p.isArchived) ?? nextDb.projects[0];
        if (first) {
          setSelectedProjectId(first.id);
          setInspectorOpen(true);
        }
      }

      if (!scanCtx?.silent) {
        setScanProgress((prev) => ({
          ...prev,
          isScanning: true,
          currentFolderLabel: event.currentFolderLabel || prev.currentFolderLabel,
          inspectedFilesCount: event.inspectedFilesCount,
          discoveredProjectsCount: event.discoveredProjectsCount,
        }));
      }
    });

    const unsubComplete = electronBridge.onScanComplete((event) => {
      const scanCtx = activeElectronScanRef.current;
      activeElectronScanRef.current = null;

      if (scanCtx) {
        for (const f of scanCtx.scannedFolders) {
          activeScanFolderKeysRef.current.delete(normalizePathKey(f.path));
        }

        const seenPathKeys = new Set(event.seenPaths.map(normalizePathKey));
        const summary = finalizeScannedScope(
          latestDatabaseRef.current,
          scanCtx.scannedFolders,
          seenPathKeys,
          scanCtx.preScanPathKeys,
          event.completedAt
        );
        latestDatabaseRef.current = summary.nextDatabase;
        setDatabase(summary.nextDatabase);

        if (scanCtx.focusFolderId) {
          const focusFolder = scanCtx.scannedFolders.find(
            (f) => f.id === scanCtx.focusFolderId
          );
          const matchedId =
            summary.nextDatabase.watchedFolders.find(
              (f) =>
                f.id === scanCtx.focusFolderId ||
                (focusFolder &&
                  normalizePathKey(f.path) === normalizePathKey(focusFolder.path))
            )?.id ?? scanCtx.focusFolderId;
          setFilterSelection({ type: 'folder', folderId: matchedId });
          setRailSection('library');
        }

        if (!scanCtx.silent) {
          if (summary.totalScopedProjectsCount === 0) {
            showNotice({
              title: 'No FL Studio Projects Found',
              message:
                event.skippedCount > 0
                  ? `Inspected ${event.inspectedFilesCount} files and skipped ${event.skippedCount} non-project or backup/autosave files. Only valid .flp projects are indexed.`
                  : 'No valid .flp files were found in the selected folder(s).',
            });
          } else {
            const movedNote =
              summary.movedOrRenamedCount > 0
                ? ` (${summary.movedOrRenamedCount} moved/renamed updated)`
                : '';
            const backupNote =
              summary.associatedBackupsCount > 0
                ? ` · ${summary.associatedBackupsCount} backup ${
                    summary.associatedBackupsCount === 1 ? 'copy' : 'copies'
                  } linked`
                : '';
            showNotice({
              title: 'Scan Complete',
              message: `Discovered ${summary.totalScopedProjectsCount} valid FL Studio (.flp) ${
                summary.totalScopedProjectsCount === 1 ? 'project' : 'projects'
              }${movedNote}${backupNote}.`,
            });
          }
        }
      }

      setScanProgress({
        isScanning: false,
        currentFolderLabel: '',
        inspectedFilesCount: 0,
        discoveredProjectsCount: 0,
      });
    });

    const unsubWatcher = electronBridge.onWatcherChanged(({ folderPath }) => {
      const targetKey = normalizePathKey(folderPath);
      const matchedFolder = latestDatabaseRef.current.watchedFolders.find(
        (f) => normalizePathKey(f.path) === targetKey
      );
      if (matchedFolder && matchedFolder.watchEnabled) {
        void startElectronScan([matchedFolder], { silent: true });
      }
    });

    return () => {
      unsubProgress();
      unsubBatch();
      unsubComplete();
      unsubWatcher();
    };
  }, [showNotice, startElectronScan]);

  // Keep Electron filesystem watchers synchronized with watchedFolders & settings
  useEffect(() => {
    if (!isHydrated || !electronBridge.isElectronRuntime) return;
    const enabledPaths = database.watchedFolders
      .filter((f) => f.watchEnabled)
      .map((f) => f.path);
    void electronBridge.setFilesystemWatcher(
      database.settings.watchFileSystemChanges && enabledPaths.length > 0,
      enabledPaths,
      DEFAULT_FLP_SCAN_OPTIONS
    );
  }, [isHydrated, database.settings.watchFileSystemChanges, database.watchedFolders]);

  // Optional auto-scan on launch in Electron desktop runtime
  useEffect(() => {
    if (!isHydrated || autoLaunchScanTriggeredRef.current) return;
    autoLaunchScanTriggeredRef.current = true;
    if (
      electronBridge.isElectronRuntime &&
      database.settings.autoScanOnLaunch &&
      database.watchedFolders.length > 0
    ) {
      void startElectronScan(database.watchedFolders, { silent: true });
    }
  }, [isHydrated, database.settings.autoScanOnLaunch, database.watchedFolders, startElectronScan]);

  // Lazy BPM metadata reading: only read .flp header on demand when inspecting a project
  useEffect(() => {
    if (!selectedProject || selectedProject.bpm > 0) return;
    if (lazyBpmCheckedRef.current.has(selectedProject.id)) return;
    lazyBpmCheckedRef.current.add(selectedProject.id);

    let cancelled = false;
    const targetId = selectedProject.id;
    const targetPath = selectedProject.filePath;

    const loadLazyMetadata = async () => {
      let bpm = 0;
      if (electronBridge.isElectronRuntime) {
        const res = await electronBridge.readProjectHeaderMetadata(targetPath);
        bpm = res.data?.bpm ?? 0;
      } else {
        const file = fileHandlesByPathRef.current.get(normalizePathKey(targetPath));
        if (file) {
          bpm = await extractFlpBpmLazy(file);
        }
      }

      if (!cancelled && bpm > 0) {
        setDatabase((prev) => ({
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === targetId && p.bpm === 0 ? { ...p, bpm } : p
          ),
        }));
      }
    };

    void loadLazyMetadata();
    return () => {
      cancelled = true;
    };
  }, [selectedProject]);

  // Progressive non-blocking scan for standalone browser File System Access handles
  const runBrowserHandleScans = useCallback(
    async (
      entries: Array<{ folder: WatchedFolder; dirHandle: DirectoryHandleLike }>,
      focusFolderId?: string
    ) => {
      const unlocked = entries.filter((entry) => {
        const key = normalizePathKey(entry.folder.path);
        if (!key || activeScanFolderKeysRef.current.has(key)) return false;
        activeScanFolderKeysRef.current.add(key);
        return true;
      });
      if (unlocked.length === 0) return;

      // Ensure watched folder entries exist immediately
      const preScanDb = latestDatabaseRef.current;
      const preScanPathKeys = new Set(
        preScanDb.projects.map((p) => normalizePathKey(p.filePath))
      );
      const cachedStats = buildCachedStatsMap(preScanDb);

      const updatedFolders = [...preScanDb.watchedFolders];
      for (const { folder } of unlocked) {
        const fKey = normalizePathKey(folder.path);
        if (
          !updatedFolders.some(
            (f) => f.id === folder.id || normalizePathKey(f.path) === fKey
          )
        ) {
          updatedFolders.push(folder);
        }
      }
      if (updatedFolders.length !== preScanDb.watchedFolders.length) {
        const withFolders = { ...preScanDb, watchedFolders: updatedFolders };
        latestDatabaseRef.current = withFolders;
        setDatabase(withFolders);
      }

      if (focusFolderId) {
        setFilterSelection({ type: 'folder', folderId: focusFolderId });
        setRailSection('library');
      }

      setScanProgress({
        isScanning: true,
        currentFolderLabel: unlocked[0].folder.label,
        inspectedFilesCount: 0,
        discoveredProjectsCount: 0,
      });

      const allSeenPaths = new Set<string>();
      let totalInspected = 0;
      let totalDiscovered = 0;
      let totalSkipped = 0;

      try {
        for (const { folder, dirHandle } of unlocked) {
          setScanProgress((prev) => ({
            ...prev,
            currentFolderLabel: folder.label,
          }));

          const result = await scanDirectoryHandleProgressive(
            dirHandle,
            folder.id,
            folder.path,
            cachedStats,
            {
              onProgress: ({ inspectedFilesCount, discoveredProjectsCount }) => {
                setScanProgress((prev) => ({
                  ...prev,
                  inspectedFilesCount: totalInspected + inspectedFilesCount,
                  discoveredProjectsCount:
                    totalDiscovered + discoveredProjectsCount,
                }));
              },
              onBatch: (batch) => {
                for (const [k, file] of batch.fileHandlesByPath.entries()) {
                  fileHandlesByPathRef.current.set(k, file);
                }

                if (batch.projects.length > 0 || batch.backups.length > 0) {
                  const nextDb = mergeScanBatch(
                    latestDatabaseRef.current,
                    batch.projects,
                    batch.backups
                  );
                  latestDatabaseRef.current = nextDb;
                  setDatabase(nextDb);

                  if (!selectedProjectIdRef.current && nextDb.projects.length > 0) {
                    const first =
                      nextDb.projects.find((p) => !p.isArchived) ??
                      nextDb.projects[0];
                    if (first) {
                      setSelectedProjectId(first.id);
                      setInspectorOpen(true);
                    }
                  }
                }

                setScanProgress((prev) => ({
                  ...prev,
                  inspectedFilesCount: totalInspected + batch.inspectedFilesCount,
                  discoveredProjectsCount:
                    totalDiscovered + batch.discoveredProjectsCount,
                }));
              },
            }
          );

          totalInspected += result.inspectedFilesCount;
          totalDiscovered += result.discoveredProjectsCount;
          totalSkipped += result.skippedFilesCount;
          for (const key of result.seenPathKeys) {
            allSeenPaths.add(key);
          }
        }

        const summary = finalizeScannedScope(
          latestDatabaseRef.current,
          unlocked.map((u) => u.folder),
          allSeenPaths,
          preScanPathKeys,
          new Date().toISOString()
        );
        latestDatabaseRef.current = summary.nextDatabase;
        setDatabase(summary.nextDatabase);

        if (summary.totalScopedProjectsCount === 0) {
          showNotice({
            title: 'No FL Studio Projects Found',
            message:
              totalSkipped > 0
                ? `Inspected ${totalInspected} files and skipped ${totalSkipped} non-project or backup/autosave files. Only valid .flp projects are indexed.`
                : 'No valid .flp files were found in the selected folder.',
          });
        } else {
          const movedNote =
            summary.movedOrRenamedCount > 0
              ? ` (${summary.movedOrRenamedCount} moved/renamed updated)`
              : '';
          const backupNote =
            summary.associatedBackupsCount > 0
              ? ` · ${summary.associatedBackupsCount} backup ${
                  summary.associatedBackupsCount === 1 ? 'copy' : 'copies'
                } linked`
              : '';
          showNotice({
            title: 'Scan Complete',
            message: `Discovered ${summary.totalScopedProjectsCount} valid FL Studio (.flp) ${
              summary.totalScopedProjectsCount === 1 ? 'project' : 'projects'
            }${movedNote}${backupNote}.`,
          });
        }
      } finally {
        for (const { folder } of unlocked) {
          activeScanFolderKeysRef.current.delete(normalizePathKey(folder.path));
        }
        setScanProgress({
          isScanning: false,
          currentFolderLabel: '',
          inspectedFilesCount: 0,
          discoveredProjectsCount: 0,
        });
      }
    },
    [showNotice]
  );

  // Open local OS Folder Selection Dialog (no browser file upload prompts)
  const handleAddFolderDialog = useCallback(async () => {
    if (electronBridge.isElectronRuntime) {
      const result = await electronBridge.selectFolderDialog();
      if (result.ok && result.data) {
        const picked = result.data;
        const prevDb = latestDatabaseRef.current;
        const existing = prevDb.watchedFolders.find(
          (f) => normalizePathKey(f.path) === normalizePathKey(picked.path)
        );
        const targetFolder: WatchedFolder = existing ?? {
          ...picked,
          path: normalizeFilePath(picked.path),
        };

        if (!existing) {
          const nextDb = {
            ...prevDb,
            watchedFolders: [...prevDb.watchedFolders, targetFolder],
          };
          latestDatabaseRef.current = nextDb;
          setDatabase(nextDb);
        }

        setFilterSelection({ type: 'folder', folderId: targetFolder.id });
        setRailSection('library');

        void startElectronScan([targetFolder], {
          focusFolderId: targetFolder.id,
        });
      }
      return;
    }

    const win = window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandleLike>;
    };

    // Standalone desktop browser local directory picker (zero upload prompt)
    if (window.self === window.top && typeof win.showDirectoryPicker === 'function') {
      try {
        const dirHandle = await win.showDirectoryPicker({ mode: 'read' });
        const existing = latestDatabaseRef.current.watchedFolders.find(
          (f) => normalizePathKey(f.path) === normalizePathKey(dirHandle.name)
        );
        const folder: WatchedFolder = existing ?? {
          id: `fld-${Date.now()}`,
          label: dirHandle.name,
          path: normalizeFilePath(dirHandle.name),
          watchEnabled: true,
          lastScannedAt: null,
          projectCount: 0,
        };
        directoryHandlesRef.current.set(folder.id, dirHandle);
        await runBrowserHandleScans([{ folder, dirHandle }], folder.id);
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
      }
    }

    showNotice({
      title: 'Local Desktop Filesystem Required',
      message:
        'StudioVault scans your local drives directly without uploading files. Launch the Electron desktop app or open localhost:5174 in a standalone browser window to select local FL Studio folders.',
    });
  }, [runBrowserHandleScans, showNotice, startElectronScan]);

  // Scan button handler
  const handleScanFolders = async () => {
    if (scanProgress.isScanning) return;

    if (electronBridge.isElectronRuntime) {
      if (database.watchedFolders.length === 0) {
        await handleAddFolderDialog();
        return;
      }
      await startElectronScan(database.watchedFolders);
      return;
    }

    if (directoryHandlesRef.current.size > 0) {
      const entries: Array<{ folder: WatchedFolder; dirHandle: DirectoryHandleLike }> = [];
      for (const [folderId, dirHandle] of directoryHandlesRef.current.entries()) {
        const folder = database.watchedFolders.find((f) => f.id === folderId) ?? {
          id: folderId,
          label: dirHandle.name,
          path: normalizeFilePath(dirHandle.name),
          watchEnabled: true,
          lastScannedAt: null,
          projectCount: 0,
        };
        entries.push({ folder, dirHandle });
      }
      await runBrowserHandleScans(entries);
      return;
    }

    await handleAddFolderDialog();
  };

  const handleRemoveFolder = (folderId: string) => {
    directoryHandlesRef.current.delete(folderId);
    const prev = latestDatabaseRef.current;
    const removedFolder = prev.watchedFolders.find((f) => f.id === folderId);
    if (removedFolder) {
      activeScanFolderKeysRef.current.delete(normalizePathKey(removedFolder.path));
    }
    const remainingFolders = prev.watchedFolders.filter((f) => f.id !== folderId);
    // Keep projects that are also covered by another remaining overlapping watched folder
    const nextProjects: FlProject[] = [];
    for (const p of prev.projects) {
      if (p.folderId !== folderId) {
        nextProjects.push(p);
        continue;
      }
      const fallbackFolder = remainingFolders.find((rf) =>
        isPathInsideFolder(p.filePath, rf.path)
      );
      if (fallbackFolder) {
        nextProjects.push({ ...p, folderId: fallbackFolder.id });
      } else {
        fileHandlesByPathRef.current.delete(normalizePathKey(p.filePath));
      }
    }
    const nextDb: StudioVaultDatabase = {
      ...prev,
      watchedFolders: remainingFolders.map((f) => ({
        ...f,
        projectCount: nextProjects.filter(
          (p) =>
            !p.isArchived &&
            (p.folderId === f.id || isPathInsideFolder(p.filePath, f.path))
        ).length,
      })),
      projects: nextProjects,
    };
    latestDatabaseRef.current = nextDb;
    setDatabase(nextDb);

    if (filterSelection.type === 'folder' && filterSelection.folderId === folderId) {
      setFilterSelection({ type: 'all' });
    }
    if (
      selectedProject &&
      !nextProjects.some((p) => p.id === selectedProject.id)
    ) {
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

  useEffect(() => {
    if (!electronBridge.isElectronRuntime) return;
    return electronBridge.onPreviewProgress((event) => {
      setPreviewGeneration(event);
    });
  }, []);

  const handleGeneratePreview = async (project: FlProject) => {
    if (previewGeneration) {
      showNotice({
        title: 'Preview Generation Busy',
        message: 'Wait for the active audio preview render to finish first.',
      });
      return;
    }

    if (!project.filePath || !project.filePath.toLowerCase().endsWith('.flp')) {
      showNotice({
        title: 'Invalid Project Path',
        message: 'A valid local .flp file path is required to generate an audio preview.',
        variant: 'error',
      });
      return;
    }

    setPreviewGeneration({
      projectId: project.id,
      stage: 'validating',
      message: 'Validating project file and local cache...',
      progressPercent: 5,
    });

    try {
      const result = await electronBridge.renderAudioPreview(
        project.id,
        project.filePath,
        database.settings.previewOutputDirectory,
        database.settings.flStudioExecutablePath
      );

      if (!result.ok || !result.data) {
        showNotice({
          title: 'Preview Generation Failed',
          message: result.message,
          channel: result.channel,
          variant: 'error',
        });
        return;
      }

      const {
        playableUrl,
        outputAudioPath,
        durationSeconds,
        waveformPeaks,
        cached,
        bitrateKbps,
      } = result.data;
      const resolvedSource = playableUrl || outputAudioPath;

      setDatabase((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === project.id
            ? {
                ...p,
                hasAudioPreview: true,
                previewFilePath: resolvedSource,
                previewDurationSeconds:
                  durationSeconds > 0 ? durationSeconds : p.previewDurationSeconds,
                waveformPeaks:
                  waveformPeaks.length > 0 ? waveformPeaks : p.waveformPeaks,
              }
            : p
        ),
      }));

      audioEngine.loadSource(resolvedSource);
      audioEngine.setVolume(playback.volume, playback.isMuted);
      const started = await audioEngine.play();

      setPlayback((prev) => ({
        ...prev,
        activeProjectId: project.id,
        isPlaying: started,
        currentTimeSeconds: 0,
        durationSeconds:
          durationSeconds > 0 ? durationSeconds : project.previewDurationSeconds || 0,
      }));

      showNotice({
        title: cached ? 'Cached Preview Loaded' : 'Preview Generated',
        message: cached
          ? `Loaded cached ${bitrateKbps} kbps MP3 preview for ${project.displayName}.`
          : `Rendered ${bitrateKbps} kbps MP3 preview for ${project.displayName}.`,
      });
    } catch (err) {
      showNotice({
        title: 'Preview Generation Failed',
        message:
          err instanceof Error
            ? err.message
            : 'Unexpected error while generating audio preview.',
        variant: 'error',
      });
    } finally {
      setPreviewGeneration(null);
    }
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

  const handleOpenBackupInFlStudio = async (backup: FlProjectBackup) => {
    const result = await electronBridge.openInFLStudio(
      backup.filePath,
      database.settings.flStudioExecutablePath
    );
    showNotice({
      title: 'Open Backup in FL Studio',
      message: result.message,
      channel: result.channel,
    });
  };

  const handleRestoreBackupVersion = async (
    project: FlProject,
    backup: FlProjectBackup
  ) => {
    const result = await electronBridge.restoreBackupVersion(
      backup.filePath,
      project.filePath
    );
    showNotice({
      title: 'Restore Backup Version',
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
    fileHandlesByPathRef.current.clear();
    activeScanFolderKeysRef.current.clear();
    lazyBpmCheckedRef.current.clear();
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
            scanProgress={scanProgress}
          />

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {filteredProjects.length === 0 ? (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-6">
                <div className="w-12 h-12 rounded-2xl bg-[#161821] border border-[#232634] flex items-center justify-center text-[#8B5CF6] mb-3.5">
                  <FolderOpen className="w-6 h-6" />
                </div>
                <h2 className="text-[16px] font-semibold text-[#F3F4F6]">
                  {searchQuery
                    ? 'No matching FL Studio projects'
                    : filterSelection.type === 'folder'
                    ? 'No FL Studio (.flp) projects found in this folder'
                    : database.projects.length === 0
                    ? 'No FL Studio projects indexed yet'
                    : 'No projects in this view'}
                </h2>
                <p className="text-[13px] text-[#6B7280] mt-1.5 max-w-md leading-relaxed">
                  {searchQuery
                    ? `No FL Studio projects matched "${searchQuery}". Try adjusting or clearing your search query.`
                    : filterSelection.type === 'folder'
                    ? 'StudioVault only indexes valid .flp project files and automatically skips Backup, Backups, Autosaves, and supporting assets.'
                    : database.projects.length === 0
                    ? 'Click Add Folder to select a directory containing your FL Studio (.flp) projects. Backup and autosave folders are skipped automatically.'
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
                  (database.projects.length === 0 || filterSelection.type === 'folder') && (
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
            previewGeneration={previewGeneration}
            onClose={() => setInspectorOpen(false)}
            onUpdateProject={handleUpdateProject}
            onOpenInFlStudio={handleOpenInFlStudio}
            onRevealInExplorer={handleRevealInExplorer}
            onGeneratePreview={handleGeneratePreview}
            onArchiveAsZip={handleArchiveAsZip}
            onOpenBackupInFlStudio={handleOpenBackupInFlStudio}
            onRestoreBackupVersion={handleRestoreBackupVersion}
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
