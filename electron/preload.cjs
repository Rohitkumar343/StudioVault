const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('studioVault', {
  isElectronRuntime: true,

  loadDatabase: () => ipcRenderer.invoke('studiovault:db:load'),
  saveDatabase: (database) => ipcRenderer.invoke('studiovault:db:save', database),

  selectFolderDialog: () => ipcRenderer.invoke('studiovault:dialog:select-folder'),

  scanWatchedFolders: (folders, cachedStats, options) =>
    ipcRenderer.invoke('studiovault:fs:scan-folders', {
      folders,
      cachedStats,
      options,
    }),

  setFilesystemWatcher: (enabled, folderPaths, options) =>
    ipcRenderer.invoke('studiovault:fs:watch', { enabled, folderPaths, options }),

  readProjectHeaderMetadata: (filePath) =>
    ipcRenderer.invoke('studiovault:fl:read-metadata', filePath),

  openInFLStudio: (projectFilePath, flStudioExecutablePath) =>
    ipcRenderer.invoke('studiovault:fl:open-project', {
      projectFilePath,
      flStudioExecutablePath,
    }),

  revealInExplorer: (targetPath) =>
    ipcRenderer.invoke('studiovault:shell:reveal-in-explorer', targetPath),

  restoreBackupVersion: (backupFilePath, targetProjectFilePath) =>
    ipcRenderer.invoke('studiovault:fl:restore-backup', {
      backupFilePath,
      targetProjectFilePath,
    }),

  renderAudioPreview: (
    projectId,
    projectFilePath,
    outputDirectory,
    flStudioExecutablePath
  ) =>
    ipcRenderer.invoke('studiovault:fl:render-preview', {
      projectId,
      projectFilePath,
      outputDirectory,
      flStudioExecutablePath,
    }),

  archiveProjectAsZip: (projectId, projectFilePath, outputDirectory) =>
    ipcRenderer.invoke('studiovault:archive:zip-project', {
      projectId,
      projectFilePath,
      outputDirectory,
    }),

  onScanProgress: (cb) => subscribe('studiovault:scan:progress', cb),
  onScanBatch: (cb) => subscribe('studiovault:scan:batch', cb),
  onScanComplete: (cb) => subscribe('studiovault:scan:complete', cb),
  onWatcherChanged: (cb) => subscribe('studiovault:watcher:changed', cb),
  onPreviewProgress: (cb) => subscribe('studiovault:preview:progress', cb),
});
