import type {
  ArtworkPresetId,
  FlProject,
  FlProjectBackup,
  StudioVaultDatabase,
  WatchedFolder,
} from '../types/project';
import type { CachedFileStat, FolderScanOptions } from '../types/electron';

const ARTWORK_PRESETS: ArtworkPresetId[] = [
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

/**
 * Backup, autosave, and system directories skipped during recursive scans
 * and directory watching (compared case-insensitively).
 */
export const EXCLUDED_DIRECTORY_NAMES = new Set([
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
]);

export const EXCLUDED_BACKUP_SUFFIXES = [
  '.flp.bak',
  '.bak',
  '.tmp',
  '.temp',
  '.swp',
  '.lock',
  '.part',
  '.crdownload',
];

export const FL_BACKUP_FILENAME_PATTERNS = [
  '^(.+?)\\s+\\(overwritten\\s+on\\s+([^)]+)\\)(?:\\s+\\(\\d+\\))?$',
  '^(.+?)\\s+\\(autosaved?\\s+(?:at|on)\\s+([^)]+)\\)(?:\\s+\\(\\d+\\))?$',
];

const OVERWRITTEN_BACKUP_REGEX =
  /^(.+?)\s+\(overwritten\s+on\s+([^)]+)\)(?:\s+\(\d+\))?$/i;
const AUTOSAVE_BACKUP_REGEX =
  /^(.+?)\s+\(autosaved?\s+(?:at|on)\s+([^)]+)\)(?:\s+\(\d+\))?$/i;

export const DEFAULT_FLP_SCAN_OPTIONS: FolderScanOptions = {
  allowedExtensions: ['.flp'],
  excludedDirectories: Array.from(EXCLUDED_DIRECTORY_NAMES),
  excludedSuffixes: EXCLUDED_BACKUP_SUFFIXES,
  backupFilenamePatterns: FL_BACKUP_FILENAME_PATTERNS,
};

export interface ParsedBackupInfo {
  isBackup: boolean;
  originalBaseName: string;
  originalProjectName: string;
  backupType: 'overwritten' | 'autosave';
  backupLabel: string;
}

/**
 * Precisely detects FL Studio backup `.flp` filenames such as:
 * - `Bollywood rhythm (overwritten on 02-12-2026 at 14h22m).flp`
 * - `Bollywood rhythm (overwritten on 02...).flp`
 * - `Bollywood rhythm (autosaved at 14h22m).flp`
 */
export function parseFlStudioBackupFilename(fileName: string): ParsedBackupInfo | null {
  const trimmed = fileName.trim();
  if (!trimmed.toLowerCase().endsWith('.flp')) {
    return null;
  }
  const stem = trimmed.slice(0, -4).trim();
  if (!stem) return null;

  const overwrittenMatch = OVERWRITTEN_BACKUP_REGEX.exec(stem);
  if (overwrittenMatch) {
    const originalBaseName = overwrittenMatch[1].trim();
    const timestampLabel = overwrittenMatch[2].trim();
    if (!originalBaseName) return null;
    return {
      isBackup: true,
      originalBaseName,
      originalProjectName: `${originalBaseName}.flp`,
      backupType: 'overwritten',
      backupLabel: `Overwritten on ${timestampLabel}`,
    };
  }

  const autosaveMatch = AUTOSAVE_BACKUP_REGEX.exec(stem);
  if (autosaveMatch) {
    const originalBaseName = autosaveMatch[1].trim();
    const timestampLabel = autosaveMatch[2].trim();
    if (!originalBaseName) return null;
    return {
      isBackup: true,
      originalBaseName,
      originalProjectName: `${originalBaseName}.flp`,
      backupType: 'autosave',
      backupLabel: `Autosaved ${timestampLabel}`,
    };
  }

  return null;
}

function pickArtworkForName(name: string): ArtworkPresetId {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return ARTWORK_PRESETS[hash % ARTWORK_PRESETS.length];
}

export function normalizeFilePath(path: string): string {
  return path.replace(/\//g, '\\').replace(/\\+$/, '').trim();
}

export function normalizePathKey(path: string): string {
  return normalizeFilePath(path).toLowerCase();
}

function getParentDirKey(filePath: string): string {
  const norm = normalizePathKey(filePath);
  const lastSlash = norm.lastIndexOf('\\');
  return lastSlash > 0 ? norm.slice(0, lastSlash) : '';
}

export function isPathInsideFolder(filePath: string, folderPath: string): boolean {
  const normFile = normalizePathKey(filePath);
  const normFolder = normalizePathKey(folderPath);
  if (!normFile || !normFolder) return false;
  return normFile === normFolder || normFile.startsWith(`${normFolder}\\`);
}

export function isExcludedDirectoryName(dirName: string): boolean {
  return EXCLUDED_DIRECTORY_NAMES.has(dirName.trim().toLowerCase());
}

export function hasExcludedDirectorySegment(relativeOrFullPath: string): boolean {
  const segments = relativeOrFullPath.split(/[\\/]+/).filter(Boolean);
  for (let i = 0; i < segments.length - 1; i++) {
    if (isExcludedDirectoryName(segments[i])) {
      return true;
    }
  }
  return false;
}

/**
 * Strict FL Studio project discovery guard.
 * Only accepts valid `.flp` files and rejects `.flp.bak`, `.bak`, `.tmp`,
 * temporary lock files, and files inside backup/autosave directories.
 */
export function isValidFlpProjectFile(fileName: string, relativeOrFullPath: string): boolean {
  const trimmed = fileName.trim();
  const lower = trimmed.toLowerCase();

  if (!trimmed || lower === '.flp') return false;
  if (lower.startsWith('~$') || lower.startsWith('.~') || lower.startsWith('._')) {
    return false;
  }
  for (const suffix of EXCLUDED_BACKUP_SUFFIXES) {
    if (lower.endsWith(suffix)) {
      return false;
    }
  }
  if (!lower.endsWith('.flp')) {
    return false;
  }
  if (hasExcludedDirectorySegment(relativeOrFullPath)) {
    return false;
  }
  return true;
}

/**
 * Lazily reads tempo (BPM) from the first 64KB of an FL Studio `.flp` binary header.
 * Never called during folder discovery; only invoked on demand when inspecting a project.
 */
export async function extractFlpBpmLazy(file: File): Promise<number> {
  try {
    const slice = file.slice(0, 65536);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);
    if (view.byteLength < 22) return 0;

    const magic =
      String.fromCharCode(view.getUint8(0)) +
      String.fromCharCode(view.getUint8(1)) +
      String.fromCharCode(view.getUint8(2)) +
      String.fromCharCode(view.getUint8(3));
    if (magic !== 'FLhd') return 0;

    const headerLen = view.getUint32(4, true);
    let offset = 8 + headerLen;
    if (offset + 8 > view.byteLength) return 0;

    const dataMagic =
      String.fromCharCode(view.getUint8(offset)) +
      String.fromCharCode(view.getUint8(offset + 1)) +
      String.fromCharCode(view.getUint8(offset + 2)) +
      String.fromCharCode(view.getUint8(offset + 3));
    if (dataMagic !== 'FLdt') return 0;

    offset += 8;
    const end = view.byteLength;

    while (offset < end) {
      const eventId = view.getUint8(offset);
      offset += 1;

      if (eventId < 64) {
        if (offset >= end) break;
        offset += 1;
      } else if (eventId < 128) {
        if (offset + 2 > end) break;
        const val = view.getUint16(offset, true);
        if (eventId === 66 && val >= 20 && val <= 300) {
          return val;
        }
        offset += 2;
      } else if (eventId < 192) {
        if (offset + 4 > end) break;
        const val = view.getUint32(offset, true);
        if (eventId === 156) {
          const bpm = Math.round(val / 1000);
          if (bpm >= 20 && bpm <= 300) {
            return bpm;
          }
        }
        offset += 4;
      } else {
        let varLen = 0;
        let shift = 0;
        while (offset < end) {
          const b = view.getUint8(offset);
          offset += 1;
          varLen |= (b & 0x7f) << shift;
          if ((b & 0x80) === 0) break;
          shift += 7;
        }
        offset += varLen;
      }
    }
  } catch {
    return 0;
  }
  return 0;
}

function createStableId(prefix: 'proj' | 'bak'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

export interface DirectoryHandleLike {
  name: string;
  kind: 'directory' | 'file';
  values(): AsyncIterable<DirectoryHandleLike | FileHandleLike>;
}

export interface FileHandleLike {
  name: string;
  kind: 'file';
  getFile(): Promise<File>;
}

/**
 * Builds a stat cache map (`normalizedPath -> { fileSize, modifiedAt, isBackup }`)
 * so scans skip re-processing unchanged files.
 */
export function buildCachedStatsMap(
  database: StudioVaultDatabase
): Record<string, CachedFileStat> {
  const cache: Record<string, CachedFileStat> = {};

  for (const project of database.projects) {
    if (project.fileSize !== undefined) {
      cache[normalizePathKey(project.filePath)] = {
        fileSize: project.fileSize,
        modifiedAt: project.modifiedAt,
        isBackup: false,
      };
    }
    if (project.backups) {
      for (const bak of project.backups) {
        cache[normalizePathKey(bak.filePath)] = {
          fileSize: bak.fileSize,
          modifiedAt: bak.modifiedAt,
          isBackup: true,
        };
      }
    }
  }

  for (const bak of database.unassociatedBackups ?? []) {
    cache[normalizePathKey(bak.filePath)] = {
      fileSize: bak.fileSize,
      modifiedAt: bak.modifiedAt,
      isBackup: true,
    };
  }

  return cache;
}

export interface ProgressiveScanBatchPayload {
  projects: FlProject[];
  backups: FlProjectBackup[];
  fileHandlesByPath: Map<string, File>;
  inspectedFilesCount: number;
  discoveredProjectsCount: number;
}

export interface ProgressiveScanResult {
  seenPathKeys: Set<string>;
  inspectedFilesCount: number;
  discoveredProjectsCount: number;
  skippedFilesCount: number;
  unchangedCount: number;
  completedAt: string;
}

const BROWSER_SCAN_BATCH_SIZE = 12;

/**
 * Non-blocking, progressive local directory scanner for standalone browser mode
 * (`showDirectoryPicker`). Reads file stat metadata ONLY (size + lastModified),
 * never reads `.flp` contents during discovery, yields periodically to keep UI
 * responsive, and streams discovered projects in small batches.
 */
export async function scanDirectoryHandleProgressive(
  dirHandle: DirectoryHandleLike,
  folderId: string,
  folderPath: string,
  cachedStats: Record<string, CachedFileStat>,
  callbacks: {
    onProgress?: (progress: {
      inspectedFilesCount: number;
      discoveredProjectsCount: number;
    }) => void;
    onBatch: (batch: ProgressiveScanBatchPayload) => void;
  },
  shouldCancel?: () => boolean
): Promise<ProgressiveScanResult> {
  const queue: Array<{ handle: DirectoryHandleLike; prefix: string }> = [
    { handle: dirHandle, prefix: normalizeFilePath(folderPath) || dirHandle.name },
  ];

  const seenPathKeys = new Set<string>();
  let inspectedFilesCount = 0;
  let discoveredProjectsCount = 0;
  let skippedFilesCount = 0;
  let unchangedCount = 0;

  let projectBatch: FlProject[] = [];
  let backupBatch: FlProjectBackup[] = [];
  let fileHandlesByPath = new Map<string, File>();

  const flushBatch = () => {
    if (
      projectBatch.length === 0 &&
      backupBatch.length === 0 &&
      fileHandlesByPath.size === 0
    ) {
      return;
    }
    callbacks.onBatch({
      projects: projectBatch,
      backups: backupBatch,
      fileHandlesByPath,
      inspectedFilesCount,
      discoveredProjectsCount,
    });
    projectBatch = [];
    backupBatch = [];
    fileHandlesByPath = new Map<string, File>();
  };

  while (queue.length > 0) {
    if (shouldCancel?.()) break;
    const current = queue.shift()!;

    try {
      for await (const entry of current.handle.values()) {
        if (shouldCancel?.()) break;

        if (entry.kind === 'directory') {
          if (!isExcludedDirectoryName(entry.name)) {
            queue.push({
              handle: entry as DirectoryHandleLike,
              prefix: `${current.prefix}\\${entry.name}`,
            });
          }
          continue;
        }

        if (entry.kind !== 'file') continue;
        inspectedFilesCount += 1;

        const fullPath = normalizeFilePath(`${current.prefix}\\${entry.name}`);
        if (!isValidFlpProjectFile(entry.name, fullPath)) {
          skippedFilesCount += 1;
          if (inspectedFilesCount % 40 === 0) {
            callbacks.onProgress?.({
              inspectedFilesCount,
              discoveredProjectsCount,
            });
            await yieldToMainThread();
          }
          continue;
        }

        const pathKey = normalizePathKey(fullPath);
        if (seenPathKeys.has(pathKey)) {
          continue;
        }
        seenPathKeys.add(pathKey);

        let file: File;
        try {
          file = await (entry as FileHandleLike).getFile();
        } catch {
          continue;
        }

        const modifiedAt = new Date(file.lastModified || Date.now()).toISOString();
        fileHandlesByPath.set(pathKey, file);

        const cached = cachedStats[pathKey];
        if (
          cached &&
          cached.fileSize === file.size &&
          cached.modifiedAt === modifiedAt
        ) {
          unchangedCount += 1;
          if (!cached.isBackup) {
            discoveredProjectsCount += 1;
          }
          if (inspectedFilesCount % 20 === 0) {
            callbacks.onProgress?.({
              inspectedFilesCount,
              discoveredProjectsCount,
            });
            await yieldToMainThread();
          }
          continue;
        }

        const backupInfo = parseFlStudioBackupFilename(entry.name);
        if (backupInfo) {
          skippedFilesCount += 1;
          backupBatch.push({
            id: createStableId('bak'),
            fileName: entry.name,
            filePath: fullPath,
            originalProjectName: backupInfo.originalProjectName,
            backupType: backupInfo.backupType,
            backupLabel: backupInfo.backupLabel,
            modifiedAt,
            fileSize: file.size,
            folderId,
          });
        } else {
          discoveredProjectsCount += 1;
          projectBatch.push({
            id: createStableId('proj'),
            fileName: entry.name,
            displayName: entry.name,
            filePath: fullPath,
            folderId,
            fileSize: file.size,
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
            artworkId: pickArtworkForName(entry.name),
            hasAudioPreview: false,
            previewDurationSeconds: 0,
            previewFilePath: null,
            waveformPeaks: [],
            notes: '',
            backups: [],
          });
        }

        if (projectBatch.length + backupBatch.length >= BROWSER_SCAN_BATCH_SIZE) {
          flushBatch();
          await yieldToMainThread();
        } else if (inspectedFilesCount % 20 === 0) {
          callbacks.onProgress?.({
            inspectedFilesCount,
            discoveredProjectsCount,
          });
          await yieldToMainThread();
        }
      }
    } catch {
      // Ignore permission or transient directory read errors
    }
  }

  flushBatch();

  return {
    seenPathKeys,
    inspectedFilesCount,
    discoveredProjectsCount,
    skippedFilesCount,
    unchangedCount,
    completedAt: new Date().toISOString(),
  };
}

/**
 * Associates detected backup `.flp` files (`(overwritten on ...)` / `(autosaved ...)`)
 * with their corresponding original `FlProject` while keeping unassociated backups out of
 * the main project cards list.
 */
export function associateBackupsWithProjects(
  projects: FlProject[],
  backups: FlProjectBackup[]
): { projects: FlProject[]; unassociatedBackups: FlProjectBackup[] } {
  const backupsByProjectId = new Map<string, FlProjectBackup[]>();
  const unassociatedBackups: FlProjectBackup[] = [];

  const uniqueBackupsByPath = new Map<string, FlProjectBackup>();
  for (const bak of backups) {
    const key = normalizePathKey(bak.filePath);
    if (!uniqueBackupsByPath.has(key)) {
      uniqueBackupsByPath.set(key, bak);
    }
  }

  for (const bak of uniqueBackupsByPath.values()) {
    const targetNameLower = bak.originalProjectName.toLowerCase();
    const bakDirKey = getParentDirKey(bak.filePath);

    // Priority 1: Match original project in the exact same directory
    let matchedProject = projects.find(
      (p) =>
        p.fileName.toLowerCase() === targetNameLower &&
        getParentDirKey(p.filePath) === bakDirKey
    );

    // Priority 2: Match original project in the same watched folder
    if (!matchedProject) {
      const folderMatches = projects.filter(
        (p) =>
          p.folderId === bak.folderId &&
          p.fileName.toLowerCase() === targetNameLower
      );
      if (folderMatches.length === 1) {
        matchedProject = folderMatches[0];
      }
    }

    if (matchedProject) {
      const list = backupsByProjectId.get(matchedProject.id) ?? [];
      list.push(bak);
      backupsByProjectId.set(matchedProject.id, list);
    } else {
      unassociatedBackups.push(bak);
    }
  }

  const nextProjects = projects.map((p) => {
    const matched = backupsByProjectId.get(p.id) ?? [];
    matched.sort(
      (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
    );
    return {
      ...p,
      backups: matched,
    };
  });

  return { projects: nextProjects, unassociatedBackups };
}

/**
 * Migrates any legacy FL Studio backup entries already present in `database.projects`
 * out of the main dashboard and attaches them to their original project's `backups` list.
 */
export function migrateBackupProjectsFromDatabase(
  database: StudioVaultDatabase
): StudioVaultDatabase {
  const mainProjects: FlProject[] = [];
  const collectedBackups: FlProjectBackup[] = [...(database.unassociatedBackups ?? [])];

  for (const project of database.projects) {
    if (project.backups && project.backups.length > 0) {
      collectedBackups.push(...project.backups);
    }
    const backupInfo = parseFlStudioBackupFilename(project.fileName);
    if (backupInfo) {
      collectedBackups.push({
        id: project.id.startsWith('bak-') ? project.id : `bak-${project.id}`,
        fileName: project.fileName,
        filePath: project.filePath,
        originalProjectName: backupInfo.originalProjectName,
        backupType: backupInfo.backupType,
        backupLabel: backupInfo.backupLabel,
        modifiedAt: project.modifiedAt,
        fileSize: project.fileSize ?? 0,
        folderId: project.folderId,
      });
    } else {
      mainProjects.push(project);
    }
  }

  const { projects, unassociatedBackups } = associateBackupsWithProjects(
    mainProjects,
    collectedBackups
  );

  const updatedFolders = database.watchedFolders.map((folder) => ({
    ...folder,
    projectCount: projects.filter(
      (p) =>
        !p.isArchived &&
        (p.folderId === folder.id || isPathInsideFolder(p.filePath, folder.path))
    ).length,
  }));

  return {
    ...database,
    projects,
    unassociatedBackups,
    watchedFolders: updatedFolders,
  };
}

/**
 * Incrementally merges a small batch of newly discovered/updated `.flp` projects and
 * backup copies into the database without blocking or creating duplicates.
 * Preserves existing user metadata (categories, tags, notes, favorites, BPM, previews).
 */
export function mergeScanBatch(
  prevDatabase: StudioVaultDatabase,
  incomingProjects: FlProject[],
  incomingBackups: FlProjectBackup[]
): StudioVaultDatabase {
  const projectByPathKey = new Map<string, FlProject>();
  const allBackupsByPathKey = new Map<string, FlProjectBackup>();

  for (const existing of prevDatabase.projects) {
    const key = normalizePathKey(existing.filePath);
    if (!projectByPathKey.has(key)) {
      projectByPathKey.set(key, existing);
    }
    if (existing.backups) {
      for (const bak of existing.backups) {
        allBackupsByPathKey.set(normalizePathKey(bak.filePath), bak);
      }
    }
  }

  for (const bak of prevDatabase.unassociatedBackups ?? []) {
    allBackupsByPathKey.set(normalizePathKey(bak.filePath), bak);
  }

  for (const incoming of incomingProjects) {
    if (parseFlStudioBackupFilename(incoming.fileName)) {
      continue;
    }
    const key = normalizePathKey(incoming.filePath);
    const existing = projectByPathKey.get(key);
    if (existing) {
      projectByPathKey.set(key, {
        ...existing,
        folderId: incoming.folderId,
        fileName: incoming.fileName,
        displayName: incoming.displayName,
        filePath: normalizeFilePath(incoming.filePath),
        fileSize: incoming.fileSize,
        modifiedAt: incoming.modifiedAt,
        bpm: existing.bpm > 0 ? existing.bpm : incoming.bpm,
      });
    } else {
      projectByPathKey.set(key, {
        ...incoming,
        filePath: normalizeFilePath(incoming.filePath),
      });
    }
  }

  for (const bak of incomingBackups) {
    allBackupsByPathKey.set(normalizePathKey(bak.filePath), {
      ...bak,
      filePath: normalizeFilePath(bak.filePath),
    });
  }

  const { projects: associatedProjects, unassociatedBackups } =
    associateBackupsWithProjects(
      Array.from(projectByPathKey.values()),
      Array.from(allBackupsByPathKey.values())
    );

  const updatedFolders = prevDatabase.watchedFolders.map((folder) => ({
    ...folder,
    projectCount: associatedProjects.filter(
      (p) =>
        !p.isArchived &&
        (p.folderId === folder.id || isPathInsideFolder(p.filePath, folder.path))
    ).length,
  }));

  return {
    ...prevDatabase,
    projects: associatedProjects,
    unassociatedBackups,
    watchedFolders: updatedFolders,
  };
}

export interface FinalizeScopeSummary {
  nextDatabase: StudioVaultDatabase;
  movedOrRenamedCount: number;
  removedMissingCount: number;
  totalScopedProjectsCount: number;
  associatedBackupsCount: number;
}

/**
 * Called when a progressive scan completes:
 * - Reconciles moved or renamed `.flp` files inside the scanned scope so user metadata
 *   (categories, tags, notes, favorites, previews) moves with the project without duplicates.
 * - Removes projects/backups inside the scanned scope that no longer exist on disk.
 * - Updates folder timestamps and project counts.
 */
export function finalizeScannedScope(
  prevDatabase: StudioVaultDatabase,
  scannedFolders: WatchedFolder[],
  seenPathKeys: Set<string>,
  preScanPathKeys: Set<string>,
  completedAt: string
): FinalizeScopeSummary {
  const scannedFolderIds = new Set(scannedFolders.map((f) => f.id));
  const scannedFolderPaths = scannedFolders.map((f) => f.path);

  const isPathInScannedScope = (filePath: string, folderId: string): boolean => {
    if (scannedFolderIds.has(folderId)) return true;
    return scannedFolderPaths.some((fp) => isPathInsideFolder(filePath, fp));
  };

  const missingInScope: FlProject[] = [];
  const newlyAddedInScope: FlProject[] = [];
  const retainedProjects: FlProject[] = [];
  const retainedBackups: FlProjectBackup[] = [];

  for (const bak of prevDatabase.unassociatedBackups ?? []) {
    const key = normalizePathKey(bak.filePath);
    if (!isPathInScannedScope(bak.filePath, bak.folderId) || seenPathKeys.has(key)) {
      retainedBackups.push(bak);
    }
  }

  for (const proj of prevDatabase.projects) {
    if (proj.backups) {
      for (const bak of proj.backups) {
        const key = normalizePathKey(bak.filePath);
        if (!isPathInScannedScope(bak.filePath, bak.folderId) || seenPathKeys.has(key)) {
          retainedBackups.push(bak);
        }
      }
    }

    const key = normalizePathKey(proj.filePath);
    const inScope = isPathInScannedScope(proj.filePath, proj.folderId);

    if (!inScope) {
      retainedProjects.push(proj);
      continue;
    }

    if (!seenPathKeys.has(key)) {
      missingInScope.push(proj);
      continue;
    }

    if (!preScanPathKeys.has(key)) {
      newlyAddedInScope.push(proj);
    } else {
      retainedProjects.push(proj);
    }
  }

  // Reconcile moved/renamed files: transfer metadata from missing entry onto newly added entry
  const consumedMissingIds = new Set<string>();
  let movedOrRenamedCount = 0;

  const findMissingMatch = (candidate: FlProject): FlProject | undefined => {
    if (candidate.fileSize === undefined) return undefined;

    // 1. Same filename + same fileSize (moved across subdirectories)
    const moved = missingInScope.find(
      (m) =>
        !consumedMissingIds.has(m.id) &&
        m.fileName.toLowerCase() === candidate.fileName.toLowerCase() &&
        m.fileSize === candidate.fileSize
    );
    if (moved) return moved;

    // 2. Same non-zero fileSize + same modifiedAt (renamed in place)
    if (candidate.fileSize > 0) {
      const renamed = missingInScope.find(
        (m) =>
          !consumedMissingIds.has(m.id) &&
          m.fileSize === candidate.fileSize &&
          m.modifiedAt === candidate.modifiedAt
      );
      if (renamed) return renamed;
    }

    return undefined;
  };

  for (const candidate of newlyAddedInScope) {
    const match = findMissingMatch(candidate);
    if (match) {
      consumedMissingIds.add(match.id);
      movedOrRenamedCount += 1;
      retainedProjects.push({
        ...match,
        folderId: candidate.folderId,
        fileName: candidate.fileName,
        displayName: candidate.displayName,
        filePath: candidate.filePath,
        fileSize: candidate.fileSize,
        modifiedAt: candidate.modifiedAt,
        bpm: match.bpm > 0 ? match.bpm : candidate.bpm,
      });
    } else {
      retainedProjects.push(candidate);
    }
  }

  const removedMissingCount = missingInScope.filter(
    (m) => !consumedMissingIds.has(m.id)
  ).length;

  // Deduplicate defensively by normalized path
  const dedupedByPath = new Map<string, FlProject>();
  for (const proj of retainedProjects) {
    const key = normalizePathKey(proj.filePath);
    if (!dedupedByPath.has(key)) {
      dedupedByPath.set(key, proj);
    }
  }

  const { projects: finalProjects, unassociatedBackups } =
    associateBackupsWithProjects(Array.from(dedupedByPath.values()), retainedBackups);

  const nextFolders = [...prevDatabase.watchedFolders];
  for (const sf of scannedFolders) {
    const sfKey = normalizePathKey(sf.path);
    const idx = nextFolders.findIndex(
      (f) => f.id === sf.id || normalizePathKey(f.path) === sfKey
    );
    if (idx >= 0) {
      nextFolders[idx] = {
        ...nextFolders[idx],
        label: sf.label || nextFolders[idx].label,
        path: sf.path || nextFolders[idx].path,
        lastScannedAt: completedAt,
      };
    } else {
      nextFolders.push({ ...sf, lastScannedAt: completedAt });
    }
  }

  const updatedFolders = nextFolders.map((folder) => ({
    ...folder,
    projectCount: finalProjects.filter(
      (p) =>
        !p.isArchived &&
        (p.folderId === folder.id || isPathInsideFolder(p.filePath, folder.path))
    ).length,
  }));

  const scopedProjects = finalProjects.filter((p) =>
    isPathInScannedScope(p.filePath, p.folderId)
  );
  const associatedBackupsCount = scopedProjects.reduce(
    (acc, p) => acc + (p.backups?.length ?? 0),
    0
  );

  return {
    nextDatabase: {
      ...prevDatabase,
      watchedFolders: updatedFolders,
      projects: finalProjects,
      unassociatedBackups,
    },
    movedOrRenamedCount,
    removedMissingCount,
    totalScopedProjectsCount: scopedProjects.length,
    associatedBackupsCount,
  };
}
