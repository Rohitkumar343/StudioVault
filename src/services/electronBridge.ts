import type {
  AudioRenderResult,
  BridgeOperationResult,
  CachedFileStat,
  FolderScanOptions,
  FolderScanResult,
  IElectronBridge,
  PreviewProgressEvent,
  ScanBatchEvent,
  ScanCompleteEvent,
  ScanProgressEvent,
  WatcherChangedEvent,
  ZipArchiveResult,
} from '../types/electron';
import type { StudioVaultDatabase, WatchedFolder } from '../types/project';
import { DEFAULT_FLP_SCAN_OPTIONS } from './folderScanner';

const NOOP_UNSUBSCRIBE = () => {};

/**
 * Clean Electron adapter layer.
 * In an Electron renderer with preload `window.studioVault`, calls delegate directly to IPC + worker threads.
 * In standalone browser mode, operations either run locally via File System Access API or return honest capability notices.
 */
class ElectronBridgeAdapter implements IElectronBridge {
  get isElectronRuntime(): boolean {
    return typeof window !== 'undefined' && Boolean(window.studioVault?.isElectronRuntime);
  }

  async loadDatabase(): Promise<StudioVaultDatabase | null> {
    if (window.studioVault) {
      return window.studioVault.loadDatabase();
    }
    return null;
  }

  async saveDatabase(database: StudioVaultDatabase): Promise<BridgeOperationResult> {
    if (window.studioVault) {
      return window.studioVault.saveDatabase(database);
    }
    return {
      supported: false,
      ok: true,
      channel: 'studiovault:db:save',
      message:
        'Saved metadata to browser local storage (Electron JSON file storage inactive in web preview).',
    };
  }

  async selectFolderDialog(): Promise<BridgeOperationResult<WatchedFolder | null>> {
    if (window.studioVault) {
      return window.studioVault.selectFolderDialog();
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:dialog:select-folder',
      message: 'Native Windows folder picker requires the Electron desktop shell.',
      data: null,
    };
  }

  async scanWatchedFolders(
    folders: WatchedFolder[],
    cachedStats: Record<string, CachedFileStat> = {},
    options: FolderScanOptions = DEFAULT_FLP_SCAN_OPTIONS
  ): Promise<BridgeOperationResult<FolderScanResult>> {
    if (window.studioVault) {
      return window.studioVault.scanWatchedFolders(folders, cachedStats, options);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fs:scan-folders',
      payload: { folders, options },
      message:
        'Background worker filesystem scanning requires the Electron desktop shell or an active browser directory handle.',
    };
  }

  async setFilesystemWatcher(
    enabled: boolean,
    folderPaths: string[],
    options: FolderScanOptions = DEFAULT_FLP_SCAN_OPTIONS
  ): Promise<BridgeOperationResult> {
    if (window.studioVault) {
      return window.studioVault.setFilesystemWatcher(enabled, folderPaths, options);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fs:watch',
      payload: { enabled, folderPaths, options },
      message: 'Live .flp directory monitoring is active in the Electron desktop app.',
    };
  }

  async readProjectHeaderMetadata(
    filePath: string
  ): Promise<BridgeOperationResult<{ bpm: number }>> {
    if (window.studioVault?.readProjectHeaderMetadata) {
      return window.studioVault.readProjectHeaderMetadata(filePath);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fl:read-metadata',
      message: 'Lazy FLP header reading is available in Electron or via active File handle.',
      data: { bpm: 0 },
    };
  }

  onScanProgress(callback: (event: ScanProgressEvent) => void): () => void {
    if (window.studioVault?.onScanProgress) {
      return window.studioVault.onScanProgress(callback);
    }
    return NOOP_UNSUBSCRIBE;
  }

  onScanBatch(callback: (event: ScanBatchEvent) => void): () => void {
    if (window.studioVault?.onScanBatch) {
      return window.studioVault.onScanBatch(callback);
    }
    return NOOP_UNSUBSCRIBE;
  }

  onScanComplete(callback: (event: ScanCompleteEvent) => void): () => void {
    if (window.studioVault?.onScanComplete) {
      return window.studioVault.onScanComplete(callback);
    }
    return NOOP_UNSUBSCRIBE;
  }

  onWatcherChanged(callback: (event: WatcherChangedEvent) => void): () => void {
    if (window.studioVault?.onWatcherChanged) {
      return window.studioVault.onWatcherChanged(callback);
    }
    return NOOP_UNSUBSCRIBE;
  }

  onPreviewProgress(callback: (event: PreviewProgressEvent) => void): () => void {
    if (window.studioVault?.onPreviewProgress) {
      return window.studioVault.onPreviewProgress(callback);
    }
    return NOOP_UNSUBSCRIBE;
  }

  async openInFLStudio(
    projectFilePath: string,
    flStudioExecutablePath: string
  ): Promise<BridgeOperationResult> {
    if (window.studioVault) {
      return window.studioVault.openInFLStudio(projectFilePath, flStudioExecutablePath);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fl:open-project',
      payload: { projectFilePath, flStudioExecutablePath },
      message:
        'Launching FL64.exe with a local .flp file path requires the Electron desktop shell.',
    };
  }

  async revealInExplorer(targetPath: string): Promise<BridgeOperationResult> {
    if (window.studioVault) {
      return window.studioVault.revealInExplorer(targetPath);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:shell:reveal-in-explorer',
      payload: { targetPath },
      message:
        'Opening Windows File Explorer at the project path requires Electron shell.showItemInFolder().',
    };
  }

  async restoreBackupVersion(
    backupFilePath: string,
    targetProjectFilePath: string
  ): Promise<BridgeOperationResult> {
    if (window.studioVault) {
      return window.studioVault.restoreBackupVersion(
        backupFilePath,
        targetProjectFilePath
      );
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fl:restore-backup',
      payload: { backupFilePath, targetProjectFilePath },
      message:
        'Restoring an older FL Studio backup copy onto the main project path requires the Electron desktop shell. Original backup files remain untouched.',
    };
  }

  async renderAudioPreview(
    projectId: string,
    projectFilePath: string,
    outputDirectory: string,
    flStudioExecutablePath = ''
  ): Promise<BridgeOperationResult<AudioRenderResult>> {
    if (window.studioVault) {
      return window.studioVault.renderAudioPreview(
        projectId,
        projectFilePath,
        outputDirectory,
        flStudioExecutablePath
      );
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fl:render-preview',
      payload: { projectId, projectFilePath, outputDirectory, flStudioExecutablePath },
      message:
        'Preview generation runs FL Studio locally on your machine and requires the Electron desktop app (npm run electron:dev).',
    };
  }

  async archiveProjectAsZip(
    projectId: string,
    projectFilePath: string,
    outputDirectory: string
  ): Promise<BridgeOperationResult<ZipArchiveResult>> {
    if (window.studioVault) {
      return window.studioVault.archiveProjectAsZip(projectId, projectFilePath, outputDirectory);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:archive:zip-project',
      payload: { projectId, projectFilePath, outputDirectory },
      message:
        'Bundling .flp files and project samples into a ZIP archive requires Electron filesystem access.',
    };
  }
}

export const electronBridge: IElectronBridge = new ElectronBridgeAdapter();
