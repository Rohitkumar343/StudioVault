import type { StudioVaultDatabase, WatchedFolder } from './project';

export interface BridgeOperationResult<T = void> {
  supported: boolean;
  ok: boolean;
  message: string;
  channel: string;
  payload?: unknown;
  data?: T;
}

export interface FolderScanResult {
  scannedFolders: string[];
  discoveredProjectsCount: number;
  updatedProjectsCount: number;
  missingPaths: string[];
  completedAt: string;
}

export interface ZipArchiveResult {
  projectId: string;
  archivePath: string;
  includedSamplesCount: number;
  sizeBytes: number;
}

export interface AudioRenderResult {
  projectId: string;
  outputAudioPath: string;
  durationSeconds: number;
}

/**
 * Contract exposed by Electron preload script (`contextBridge.exposeInMainWorld('studioVault', ...)`).
 * Phase 2 Electron main process implements these IPC handlers natively.
 */
export interface IElectronBridge {
  readonly isElectronRuntime: boolean;

  // Local JSON metadata persistence
  loadDatabase(): Promise<StudioVaultDatabase | null>;
  saveDatabase(database: StudioVaultDatabase): Promise<BridgeOperationResult>;

  // Folder selection & filesystem scanning / watching
  selectFolderDialog(): Promise<BridgeOperationResult<WatchedFolder | null>>;
  scanWatchedFolders(folderPaths: string[]): Promise<BridgeOperationResult<FolderScanResult>>;
  setFilesystemWatcher(enabled: boolean, folderPaths: string[]): Promise<BridgeOperationResult>;

  // FL Studio & Windows Explorer actions
  openInFLStudio(
    projectFilePath: string,
    flStudioExecutablePath: string
  ): Promise<BridgeOperationResult>;
  revealInExplorer(targetPath: string): Promise<BridgeOperationResult>;

  // Audio rendering & ZIP packaging
  renderAudioPreview(
    projectId: string,
    projectFilePath: string,
    outputDirectory: string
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
