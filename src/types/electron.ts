import type { FlProject, FlProjectBackup, StudioVaultDatabase, WatchedFolder } from './project';

export interface BridgeOperationResult<T = void> {
  supported: boolean;
  ok: boolean;
  message: string;
  channel: string;
  payload?: unknown;
  data?: T;
}

export interface FolderScanOptions {
  allowedExtensions: ['.flp'];
  excludedDirectories: string[];
  excludedSuffixes: string[];
  backupFilenamePatterns: string[];
}

export interface CachedFileStat {
  fileSize: number;
  modifiedAt: string;
  isBackup?: boolean;
}

export interface ScanBatchEvent {
  currentFolderLabel: string;
  projects: FlProject[];
  backups: FlProjectBackup[];
  inspectedFilesCount: number;
  discoveredProjectsCount: number;
  skippedCount: number;
  unchangedCount: number;
}

export interface ScanProgressEvent {
  currentFolderLabel: string;
  inspectedFilesCount: number;
  discoveredProjectsCount: number;
}

export interface ScanCompleteEvent {
  inspectedFilesCount: number;
  discoveredProjectsCount: number;
  skippedCount: number;
  unchangedCount: number;
  seenPaths: string[];
  completedAt: string;
}

export interface WatcherChangedEvent {
  folderPath: string;
}

export interface FolderScanResult {
  scannedFolders: string[];
  discoveredProjects: FlProject[];
  discoveredBackups: FlProjectBackup[];
  discoveredProjectsCount: number;
  updatedProjectsCount: number;
  reconciledMovedCount: number;
  skippedBackupCount: number;
  missingPaths: string[];
  completedAt: string;
}

export interface ZipArchiveResult {
  projectId: string;
  archivePath: string;
  includedSamplesCount: number;
  sizeBytes: number;
}

export type PreviewRenderStage =
  | 'validating'
  | 'cache-hit'
  | 'rendering'
  | 'encoding'
  | 'finalizing';

export interface PreviewProgressEvent {
  projectId: string;
  stage: PreviewRenderStage;
  message: string;
  progressPercent: number;
}

export interface AudioRenderResult {
  projectId: string;
  outputAudioPath: string;
  playableUrl: string;
  durationSeconds: number;
  bitrateKbps: number;
  waveformPeaks: number[];
  cached: boolean;
}

/**
 * Contract exposed by Electron preload script (`contextBridge.exposeInMainWorld('studioVault', ...)`).
 * Electron main process + worker_threads implement these IPC handlers natively.
 */
export interface IElectronBridge {
  readonly isElectronRuntime: boolean;

  // Local JSON metadata persistence
  loadDatabase(): Promise<StudioVaultDatabase | null>;
  saveDatabase(database: StudioVaultDatabase): Promise<BridgeOperationResult>;

  // Folder selection & progressive worker-thread .flp filesystem scanning / watching
  selectFolderDialog(): Promise<BridgeOperationResult<WatchedFolder | null>>;
  scanWatchedFolders(
    folders: WatchedFolder[],
    cachedStats?: Record<string, CachedFileStat>,
    options?: FolderScanOptions
  ): Promise<BridgeOperationResult<FolderScanResult>>;
  setFilesystemWatcher(
    enabled: boolean,
    folderPaths: string[],
    options?: FolderScanOptions
  ): Promise<BridgeOperationResult>;

  // Lazy FLP header inspection (called on demand when selecting a project, never during scan)
  readProjectHeaderMetadata(
    filePath: string
  ): Promise<BridgeOperationResult<{ bpm: number }>>;

  // Progressive scan, preview render & watcher IPC event subscriptions
  onScanProgress(callback: (event: ScanProgressEvent) => void): () => void;
  onScanBatch(callback: (event: ScanBatchEvent) => void): () => void;
  onScanComplete(callback: (event: ScanCompleteEvent) => void): () => void;
  onWatcherChanged(callback: (event: WatcherChangedEvent) => void): () => void;
  onPreviewProgress(callback: (event: PreviewProgressEvent) => void): () => void;

  // FL Studio & Windows Explorer actions
  openInFLStudio(
    projectFilePath: string,
    flStudioExecutablePath: string
  ): Promise<BridgeOperationResult>;
  revealInExplorer(targetPath: string): Promise<BridgeOperationResult>;
  restoreBackupVersion(
    backupFilePath: string,
    targetProjectFilePath: string
  ): Promise<BridgeOperationResult>;

  // Audio rendering & ZIP packaging
  renderAudioPreview(
    projectId: string,
    projectFilePath: string,
    outputDirectory: string,
    flStudioExecutablePath?: string
  ): Promise<BridgeOperationResult<AudioRenderResult>>;
  archiveProjectAsZip(
    projectId: string,
    projectFilePath: string,
    outputDirectory: string
  ): Promise<BridgeOperationResult<ZipArchiveResult>>;
}

declare global {
  interface Window {
    studioVault?: IElectronBridge;
  }
}
