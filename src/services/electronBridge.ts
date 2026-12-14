import type {
  AudioRenderResult,
  BridgeOperationResult,
  FolderScanResult,
  IElectronBridge,
  ZipArchiveResult,
} from '../types/electron';
import type { StudioVaultDatabase, WatchedFolder } from '../types/project';

/**
 * Clean Electron adapter layer.
 * In an Electron renderer with preload `window.studioVault`, calls delegate directly to IPC.
 * In the browser UI preview (Phase 1), calls return honest capability responses without faking
 * filesystem scans, ZIP creation, or audio preview generation.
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
      message: 'Saved metadata to browser local storage (Electron JSON file storage inactive in web preview).',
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
      message:
        'Native Windows folder picker requires the Electron desktop shell. You can still register a Windows folder path manually in metadata.',
      data: null,
    };
  }

  async scanWatchedFolders(
    folderPaths: string[]
  ): Promise<BridgeOperationResult<FolderScanResult>> {
    if (window.studioVault) {
      return window.studioVault.scanWatchedFolders(folderPaths);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fs:scan-folders',
      payload: { folderPaths },
      message:
        'Filesystem scanning for .flp headers requires the Electron Node.js main process. Ready for Phase 2 IPC wiring.',
    };
  }

  async setFilesystemWatcher(
    enabled: boolean,
    folderPaths: string[]
  ): Promise<BridgeOperationResult> {
    if (window.studioVault) {
      return window.studioVault.setFilesystemWatcher(enabled, folderPaths);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fs:watch',
      payload: { enabled, folderPaths },
      message:
        'Live filesystem monitoring (chokidar / fs.watch) is prepared for the Electron main process.',
    };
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

  async renderAudioPreview(
    projectId: string,
    projectFilePath: string,
    outputDirectory: string
  ): Promise<BridgeOperationResult<AudioRenderResult>> {
    if (window.studioVault) {
      return window.studioVault.renderAudioPreview(projectId, projectFilePath, outputDirectory);
    }
    return {
      supported: false,
      ok: false,
      channel: 'studiovault:fl:render-preview',
      payload: { projectId, projectFilePath, outputDirectory },
      message:
        'Automated FL Studio CLI audio rendering is not simulated in web preview. Hooked to Electron IPC for Phase 2.',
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
