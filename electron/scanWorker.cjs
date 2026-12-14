const { parentPort, workerData } = require('node:worker_threads');
const fs = require('node:fs/promises');
const path = require('node:path');

const EXCLUDED_DIRS = new Set(
  (workerData?.options?.excludedDirectories || [
    'backup',
    'backups',
    'autosave',
    'autosaves',
    'auto-save',
    'auto-saves',
    '.git',
    'node_modules',
    '__macosx',
    '$recycle.bin',
    'system volume information',
  ]).map((d) => String(d).toLowerCase())
);

const EXCLUDED_SUFFIXES = (workerData?.options?.excludedSuffixes || [
  '.flp.bak',
  '.bak',
  '.tmp',
  '.temp',
  '.swp',
  '.lock',
  '.part',
  '.crdownload',
]).map((s) => String(s).toLowerCase());

const OVERWRITTEN_REGEX = /^(.+?)\s+\(overwritten\s+on\s+([^)]+)\)(?:\s+\(\d+\))?$/i;
const AUTOSAVE_REGEX = /^(.+?)\s+\(autosaved?\s+(?:at|on)\s+([^)]+)\)(?:\s+\(\d+\))?$/i;

const BATCH_SIZE = 15;
const ARTWORK_PRESETS = [
  'moon-clouds',
  'misty-peaks',
  'palm-twilight',
  'pine-forest',
  'rainy-window',
  'starry-moon',
  'rainy-street',
  'cherry-blossom',
  'golden-field',
  'night-studio',
  'dusk-horizon',
  'violet-mist',
];

function pickArtworkForName(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return ARTWORK_PRESETS[hash % ARTWORK_PRESETS.length];
}

function normalizePathKey(p) {
  return String(p || '')
    .replace(/\//g, '\\')
    .replace(/\\+$/, '')
    .trim()
    .toLowerCase();
}

function isValidFlpFilename(fileName) {
  const trimmed = fileName.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === '.flp') return false;
  if (lower.startsWith('~$') || lower.startsWith('.~') || lower.startsWith('._')) {
    return false;
  }
  for (const suffix of EXCLUDED_SUFFIXES) {
    if (lower.endsWith(suffix)) return false;
  }
  return lower.endsWith('.flp');
}

function parseFlBackupFilename(fileName) {
  const stem = fileName.trim().slice(0, -4).trim();
  if (!stem) return null;

  const overwrittenMatch = OVERWRITTEN_REGEX.exec(stem);
  if (overwrittenMatch) {
    const originalBaseName = overwrittenMatch[1].trim();
    if (!originalBaseName) return null;
    return {
      originalProjectName: `${originalBaseName}.flp`,
      backupType: 'overwritten',
      backupLabel: `Overwritten on ${overwrittenMatch[2].trim()}`,
    };
  }

  const autosaveMatch = AUTOSAVE_REGEX.exec(stem);
  if (autosaveMatch) {
    const originalBaseName = autosaveMatch[1].trim();
    if (!originalBaseName) return null;
    return {
      originalProjectName: `${originalBaseName}.flp`,
      backupType: 'autosave',
      backupLabel: `Autosaved ${autosaveMatch[2].trim()}`,
    };
  }

  return null;
}

async function run() {
  const folders = Array.isArray(workerData?.folders) ? workerData.folders : [];
  // Map of normalized filePath -> { fileSize, modifiedAt, isBackup } for unchanged file skipping
  const cachedStats = new Map(Object.entries(workerData?.cachedStats || {}));

  let inspectedFilesCount = 0;
  let discoveredProjectsCount = 0;
  let skippedCount = 0;
  let unchangedCount = 0;

  let projectBatch = [];
  let backupBatch = [];
  const seenPaths = [];

  const flushBatch = (currentFolderLabel) => {
    if (projectBatch.length === 0 && backupBatch.length === 0) return;
    parentPort.postMessage({
      type: 'batch',
      currentFolderLabel,
      projects: projectBatch,
      backups: backupBatch,
      inspectedFilesCount,
      discoveredProjectsCount,
      skippedCount,
      unchangedCount,
    });
    projectBatch = [];
    backupBatch = [];
  };

  for (const folder of folders) {
    const rootPath = folder.path;
    const folderId = folder.id;
    const folderLabel = folder.label || path.basename(rootPath);
    const queue = [rootPath];

    while (queue.length > 0) {
      const currentDir = queue.shift();
      let dirHandle;
      try {
        dirHandle = await fs.opendir(currentDir);
      } catch {
        continue;
      }

      try {
        for await (const dirent of dirHandle) {
          if (dirent.isDirectory()) {
            if (!EXCLUDED_DIRS.has(dirent.name.toLowerCase())) {
              queue.push(path.join(currentDir, dirent.name));
            }
            continue;
          }

          if (!dirent.isFile()) continue;
          inspectedFilesCount += 1;

          if (!isValidFlpFilename(dirent.name)) {
            skippedCount += 1;
            if (inspectedFilesCount % 100 === 0) {
              parentPort.postMessage({
                type: 'progress',
                currentFolderLabel: folderLabel,
                inspectedFilesCount,
                discoveredProjectsCount,
              });
            }
            continue;
          }

          const fullPath = path.join(currentDir, dirent.name);
          const normKey = normalizePathKey(fullPath);
          seenPaths.push(normKey);

          let stat;
          try {
            stat = await fs.stat(fullPath);
          } catch {
            continue;
          }

          const modifiedAt = new Date(stat.mtimeMs).toISOString();
          const cached = cachedStats.get(normKey);
          if (
            cached &&
            cached.fileSize === stat.size &&
            cached.modifiedAt === modifiedAt
          ) {
            unchangedCount += 1;
            discoveredProjectsCount += cached.isBackup ? 0 : 1;
            continue;
          }

          const backupInfo = parseFlBackupFilename(dirent.name);
          if (backupInfo) {
            skippedCount += 1;
            backupBatch.push({
              id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              fileName: dirent.name,
              filePath: fullPath,
              originalProjectName: backupInfo.originalProjectName,
              backupType: backupInfo.backupType,
              backupLabel: backupInfo.backupLabel,
              modifiedAt,
              fileSize: stat.size,
              folderId,
            });
          } else {
            discoveredProjectsCount += 1;
            projectBatch.push({
              id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              fileName: dirent.name,
              displayName: dirent.name,
              filePath: fullPath,
              folderId,
              fileSize: stat.size,
              categoryId: null,
              tags: [],
              bpm: 0,
              musicalKey: 'C Minor',
              timeSpentMinutes: 0,
              samplesCount: 0,
              modifiedAt,
              lastOpenedAt: null,
              isFavorite: false,
              isArchived: false,
              artworkId: pickArtworkForName(dirent.name),
              hasAudioPreview: false,
              previewDurationSeconds: 0,
              previewFilePath: null,
              waveformPeaks: [],
              notes: '',
              backups: [],
            });
          }

          if (projectBatch.length + backupBatch.length >= BATCH_SIZE) {
            flushBatch(folderLabel);
          }
        }
      } catch {
        // Ignore individual directory iteration errors
      }
    }

    flushBatch(folderLabel);
  }

  parentPort.postMessage({
    type: 'done',
    inspectedFilesCount,
    discoveredProjectsCount,
    skippedCount,
    unchangedCount,
    seenPaths,
    completedAt: new Date().toISOString(),
  });
}

run().catch((err) => {
  parentPort.postMessage({
    type: 'error',
    message: err?.message || 'Worker scan failed.',
  });
});
