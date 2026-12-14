const { app, BrowserWindow, dialog, ipcMain, protocol, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { Readable } = require('node:stream');
const { Worker } = require('node:worker_threads');
const { generateProjectPreview } = require('./previewService.cjs');

const DB_FILENAME = 'studiovault-metadata.json';
const activeFolderScans = new Set();
const activeWatchers = new Map();
const watcherDebounceTimers = new Map();
const allowedPreviewDirs = new Set();
let mainWindow = null;

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'studiovault-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

function getDbPath() {
  return path.join(app.getPath('userData'), DB_FILENAME);
}

function getDefaultPreviewCacheDir() {
  return path.join(app.getPath('userData'), 'preview-cache');
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function readFlpBpmLazy(filePath) {
  let handle;
  try {
    handle = await fsp.open(filePath, 'r');
    const buffer = Buffer.alloc(65536);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead < 22) return 0;

    if (buffer.toString('ascii', 0, 4) !== 'FLhd') return 0;
    const headerLen = buffer.readUInt32LE(4);
    let offset = 8 + headerLen;
    if (offset + 8 > bytesRead) return 0;
    if (buffer.toString('ascii', offset, offset + 4) !== 'FLdt') return 0;
    offset += 8;

    while (offset < bytesRead) {
      const eventId = buffer.readUInt8(offset);
      offset += 1;
      if (eventId < 64) {
        offset += 1;
      } else if (eventId < 128) {
        if (offset + 2 > bytesRead) break;
        const val = buffer.readUInt16LE(offset);
        if (eventId === 66 && val >= 20 && val <= 300) return val;
        offset += 2;
      } else if (eventId < 192) {
        if (offset + 4 > bytesRead) break;
        const val = buffer.readUInt32LE(offset);
        if (eventId === 156) {
          const bpm = Math.round(val / 1000);
          if (bpm >= 20 && bpm <= 300) return bpm;
        }
        offset += 4;
      } else {
        let varLen = 0;
        let shift = 0;
        while (offset < bytesRead) {
          const b = buffer.readUInt8(offset);
          offset += 1;
          varLen |= (b & 0x7f) << shift;
          if ((b & 0x80) === 0) break;
          shift += 7;
        }
        offset += varLen;
      }
    }
    return 0;
  } catch {
    return 0;
  } finally {
    await handle?.close();
  }
}

function normalizePathKey(p) {
  return String(p || '')
    .replace(/\//g, '\\')
    .replace(/\\+$/, '')
    .trim()
    .toLowerCase();
}

function startWorkerScan(folders, cachedStats, options) {
  const safeFolders = Array.isArray(folders) ? folders : [];
  const foldersToScan = safeFolders.filter((f) => {
    const key = normalizePathKey(f.path);
    if (!key || activeFolderScans.has(key)) return false;
    activeFolderScans.add(key);
    return true;
  });

  if (foldersToScan.length === 0) {
    return Promise.resolve({
      supported: true,
      ok: true,
      channel: 'studiovault:fs:scan-folders',
      message: 'Scan already in progress for selected folder(s).',
    });
  }

  return new Promise((resolve) => {
    const worker = new Worker(path.join(__dirname, 'scanWorker.cjs'), {
      workerData: {
        folders: foldersToScan,
        cachedStats: cachedStats || {},
        options,
      },
    });

    const releaseLocks = () => {
      for (const f of foldersToScan) {
        activeFolderScans.delete(normalizePathKey(f.path));
      }
    };

    worker.on('message', (msg) => {
      if (msg.type === 'progress') {
        sendToRenderer('studiovault:scan:progress', msg);
      } else if (msg.type === 'batch') {
        sendToRenderer('studiovault:scan:batch', msg);
      } else if (msg.type === 'done') {
        releaseLocks();
        sendToRenderer('studiovault:scan:complete', msg);
        resolve({
          supported: true,
          ok: true,
          channel: 'studiovault:fs:scan-folders',
          message: `Scanned ${msg.discoveredProjectsCount} FL Studio projects.`,
          data: {
            scannedFolders: foldersToScan.map((f) => f.path),
            discoveredProjects: [],
            discoveredBackups: [],
            discoveredProjectsCount: msg.discoveredProjectsCount,
            updatedProjectsCount: 0,
            reconciledMovedCount: 0,
            skippedBackupCount: msg.skippedCount,
            missingPaths: [],
            completedAt: msg.completedAt,
          },
        });
      } else if (msg.type === 'error') {
        releaseLocks();
        sendToRenderer('studiovault:scan:complete', {
          inspectedFilesCount: 0,
          discoveredProjectsCount: 0,
          skippedCount: 0,
          unchangedCount: 0,
          seenPaths: [],
          completedAt: new Date().toISOString(),
        });
        resolve({
          supported: true,
          ok: false,
          channel: 'studiovault:fs:scan-folders',
          message: msg.message,
        });
      }
    });

    worker.on('error', (err) => {
      releaseLocks();
      sendToRenderer('studiovault:scan:complete', {
        inspectedFilesCount: 0,
        discoveredProjectsCount: 0,
        skippedCount: 0,
        unchangedCount: 0,
        seenPaths: [],
        completedAt: new Date().toISOString(),
      });
      resolve({
        supported: true,
        ok: false,
        channel: 'studiovault:fs:scan-folders',
        message: err?.message || 'Scan worker crashed.',
      });
    });
  });
}

function configureWatchers(enabled, folderPaths, options) {
  for (const watcher of activeWatchers.values()) {
    watcher.close();
  }
  activeWatchers.clear();

  for (const timer of watcherDebounceTimers.values()) {
    clearTimeout(timer);
  }
  watcherDebounceTimers.clear();

  if (!enabled || !Array.isArray(folderPaths)) return;

  const excludedDirs = new Set(
    (options?.excludedDirectories || ['backup', 'backups', 'autosave', 'autosaves']).map(
      (d) => d.toLowerCase()
    )
  );
  const excludedSuffixes = (
    options?.excludedSuffixes || ['.flp.bak', '.bak', '.tmp', '.temp', '.swp', '.lock']
  ).map((s) => s.toLowerCase());

  for (const folderPath of folderPaths) {
    try {
      const watcher = fs.watch(
        folderPath,
        { recursive: true },
        (_eventType, filename) => {
          if (!filename) return;
          const lower = String(filename).toLowerCase();
          if (!lower.endsWith('.flp')) return;
          if (excludedSuffixes.some((sfx) => lower.endsWith(sfx))) return;
          const segments = lower.split(/[\\/]+/);
          if (segments.some((seg) => excludedDirs.has(seg))) return;

          const key = normalizePathKey(folderPath);
          if (activeFolderScans.has(key)) return;
          if (watcherDebounceTimers.has(key)) {
            clearTimeout(watcherDebounceTimers.get(key));
          }
          watcherDebounceTimers.set(
            key,
            setTimeout(() => {
              watcherDebounceTimers.delete(key);
              if (!activeFolderScans.has(key)) {
                sendToRenderer('studiovault:watcher:changed', { folderPath });
              }
            }, 600)
          );
        }
      );
      activeWatchers.set(normalizePathKey(folderPath), watcher);
    } catch {
      // Ignore invalid or inaccessible watch directories
    }
  }
}

function registerAllowedPreviewDirFromDb(database) {
  const dir = database?.settings?.previewOutputDirectory;
  if (typeof dir === 'string' && dir.trim()) {
    allowedPreviewDirs.add(path.resolve(dir.trim()));
  }
}

function registerMediaProtocol() {
  const AUDIO_MIME_TYPES = {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.flac': 'audio/flac',
  };

  protocol.handle('studiovault-media', async (request) => {
    try {
      const parsed = new URL(request.url);
      if (parsed.hostname !== 'preview') {
        return new Response('Forbidden', { status: 403 });
      }
      const fileParam = parsed.searchParams.get('file');
      if (!fileParam) {
        return new Response('Missing file parameter', { status: 400 });
      }

      const targetPath = path.resolve(fileParam);
      const ext = path.extname(targetPath).toLowerCase();
      const mimeType = AUDIO_MIME_TYPES[ext];
      if (!mimeType) {
        return new Response('Unsupported media type', { status: 403 });
      }

      const normTarget = normalizePathKey(targetPath);
      const isAllowed = Array.from(allowedPreviewDirs).some((dir) => {
        const normDir = normalizePathKey(dir);
        return normDir && normTarget.startsWith(`${normDir}\\`);
      });
      if (!isAllowed) {
        return new Response('Access denied outside preview cache', { status: 403 });
      }

      const stat = await fsp.stat(targetPath);
      if (!stat.isFile()) {
        return new Response('Not found', { status: 404 });
      }

      const rangeHeader = request.headers.get('range');
      if (rangeHeader) {
        const match = /^bytes=(\d+)-(\d*)$/i.exec(rangeHeader.trim());
        if (match) {
          const start = Number(match[1]);
          const end = match[2]
            ? Math.min(stat.size - 1, Number(match[2]))
            : stat.size - 1;
          if (start >= stat.size || start > end) {
            return new Response('Range Not Satisfiable', {
              status: 416,
              headers: { 'Content-Range': `bytes */${stat.size}` },
            });
          }
          const chunkSize = end - start + 1;
          const stream = Readable.toWeb(
            fs.createReadStream(targetPath, { start, end })
          );
          return new Response(stream, {
            status: 206,
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(chunkSize),
              'Content-Range': `bytes ${start}-${end}/${stat.size}`,
              'Accept-Ranges': 'bytes',
            },
          });
        }
      }

      const stream = Readable.toWeb(fs.createReadStream(targetPath));
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Content-Length': String(stat.size),
          'Accept-Ranges': 'bytes',
        },
      });
    } catch {
      return new Response('Audio preview not found', { status: 404 });
    }
  });
}

function registerIpcHandlers() {
  ipcMain.handle('studiovault:db:load', async () => {
    try {
      const raw = await fsp.readFile(getDbPath(), 'utf8');
      const parsed = JSON.parse(raw);
      registerAllowedPreviewDirFromDb(parsed);
      return parsed;
    } catch {
      return null;
    }
  });

  ipcMain.handle('studiovault:db:save', async (_event, database) => {
    try {
      registerAllowedPreviewDirFromDb(database);
      await fsp.writeFile(getDbPath(), JSON.stringify(database, null, 2), 'utf8');
      return { supported: true, ok: true, channel: 'studiovault:db:save', message: 'Saved.' };
    } catch (err) {
      return {
        supported: true,
        ok: false,
        channel: 'studiovault:db:save',
        message: err?.message || 'Failed to save database.',
      };
    }
  });

  ipcMain.handle('studiovault:dialog:select-folder', async () => {
    const dialogOptions = {
      title: 'Select FL Studio Projects Folder',
      properties: ['openDirectory'],
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    if (result.canceled || result.filePaths.length === 0) {
      return {
        supported: true,
        ok: false,
        channel: 'studiovault:dialog:select-folder',
        message: 'Folder selection canceled.',
        data: null,
      };
    }
    const folderPath = result.filePaths[0];
    return {
      supported: true,
      ok: true,
      channel: 'studiovault:dialog:select-folder',
      message: 'Selected folder.',
      data: {
        id: `fld-${Date.now()}`,
        path: folderPath,
        label: path.basename(folderPath) || folderPath,
        watchEnabled: true,
        lastScannedAt: null,
        projectCount: 0,
      },
    };
  });

  ipcMain.handle(
    'studiovault:fs:scan-folders',
    async (_event, { folders, cachedStats, options }) => {
      return startWorkerScan(folders, cachedStats, options);
    }
  );

  ipcMain.handle('studiovault:fs:watch', (_event, { enabled, folderPaths, options }) => {
    configureWatchers(enabled, folderPaths, options);
    return {
      supported: true,
      ok: true,
      channel: 'studiovault:fs:watch',
      message: enabled ? 'Directory watcher enabled.' : 'Directory watcher paused.',
    };
  });

  ipcMain.handle('studiovault:fl:read-metadata', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !filePath.trim()) {
      return {
        supported: true,
        ok: false,
        channel: 'studiovault:fl:read-metadata',
        message: 'Invalid project file path.',
        data: { bpm: 0 },
      };
    }
    const bpm = await readFlpBpmLazy(filePath);
    return {
      supported: true,
      ok: true,
      channel: 'studiovault:fl:read-metadata',
      message: 'Metadata read.',
      data: { bpm },
    };
  });

  ipcMain.handle(
    'studiovault:fl:open-project',
    async (_event, { projectFilePath, flStudioExecutablePath }) => {
      try {
        if (typeof projectFilePath !== 'string' || !projectFilePath.trim()) {
          throw new Error('Invalid project file path.');
        }
        if (flStudioExecutablePath && fs.existsSync(flStudioExecutablePath)) {
          const child = spawn(flStudioExecutablePath, [projectFilePath], {
            detached: true,
            stdio: 'ignore',
          });
          child.unref();
        } else {
          await shell.openPath(projectFilePath);
        }
        return {
          supported: true,
          ok: true,
          channel: 'studiovault:fl:open-project',
          message: `Opened ${path.basename(projectFilePath)} in FL Studio.`,
        };
      } catch (err) {
        return {
          supported: true,
          ok: false,
          channel: 'studiovault:fl:open-project',
          message: err?.message || 'Failed to launch FL Studio.',
        };
      }
    }
  );

  ipcMain.handle('studiovault:shell:reveal-in-explorer', async (_event, targetPath) => {
    if (typeof targetPath === 'string' && targetPath.trim()) {
      shell.showItemInFolder(targetPath);
    }
    return {
      supported: true,
      ok: true,
      channel: 'studiovault:shell:reveal-in-explorer',
      message: 'Opened in Explorer.',
    };
  });

  ipcMain.handle(
    'studiovault:fl:restore-backup',
    async (_event, { backupFilePath, targetProjectFilePath }) => {
      try {
        if (
          typeof backupFilePath !== 'string' ||
          typeof targetProjectFilePath !== 'string'
        ) {
          throw new Error('Invalid backup or target path.');
        }
        await fsp.copyFile(backupFilePath, targetProjectFilePath);
        return {
          supported: true,
          ok: true,
          channel: 'studiovault:fl:restore-backup',
          message: `Restored ${path.basename(backupFilePath)} onto ${path.basename(
            targetProjectFilePath
          )}. Original backup preserved.`,
        };
      } catch (err) {
        return {
          supported: true,
          ok: false,
          channel: 'studiovault:fl:restore-backup',
          message: err?.message || 'Failed to restore backup file.',
        };
      }
    }
  );

  ipcMain.handle(
    'studiovault:fl:render-preview',
    async (
      _event,
      { projectId, projectFilePath, outputDirectory, flStudioExecutablePath }
    ) => {
      return generateProjectPreview({
        projectId,
        projectFilePath,
        outputDirectory,
        flStudioExecutablePath,
        defaultCacheDir: getDefaultPreviewCacheDir(),
        allowedPreviewDirs,
        onProgress: (progress) => {
          sendToRenderer('studiovault:preview:progress', progress);
        },
      });
    }
  );
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#0B0C10',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.STUDIOVAULT_DEV_URL || 'http://localhost:5174';
  let retryCount = 0;

  mainWindow.webContents.on('did-fail-load', () => {
    if (retryCount < 10 && mainWindow && !mainWindow.isDestroyed()) {
      retryCount += 1;
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          void mainWindow.loadURL(devUrl);
        }
      }, 400);
    }
  });

  void mainWindow.loadURL(devUrl);
}

app.whenReady().then(() => {
  allowedPreviewDirs.add(path.resolve(getDefaultPreviewCacheDir()));
  registerMediaProtocol();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  for (const watcher of activeWatchers.values()) {
    watcher.close();
  }
  activeWatchers.clear();
  for (const timer of watcherDebounceTimers.values()) {
    clearTimeout(timer);
  }
  watcherDebounceTimers.clear();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
