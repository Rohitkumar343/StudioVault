import type { ArtworkPresetId, FlProject, WatchedFolder } from '../types/project';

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

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac']);

function pickArtworkForName(name: string): ArtworkPresetId {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return ARTWORK_PRESETS[hash % ARTWORK_PRESETS.length];
}

function getBaseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return (dot > 0 ? fileName.slice(0, dot) : fileName).toLowerCase();
}

function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
}

/**
 * Safely reads tempo (BPM) from an FL Studio .flp binary header if present.
 * Returns 0 if the file is not a standard FLP binary or tempo chunk is absent.
 */
async function tryParseFlpBpm(file: File): Promise<number> {
  try {
    const slice = file.slice(0, 65536);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);
    if (view.byteLength < 22) return 0;

    // Check "FLhd" magic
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
        // Variable length data event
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

export interface ScannedFolderBundle {
  folder: WatchedFolder;
  projects: FlProject[];
}

export async function buildProjectsFromFileList(
  files: File[],
  existingFolderId?: string,
  explicitFolderLabel?: string
): Promise<ScannedFolderBundle | null> {
  if (files.length === 0) return null;

  const firstRel = files[0].webkitRelativePath || '';
  const rootFolderName =
    explicitFolderLabel ||
    (firstRel.includes('/') ? firstRel.split('/')[0] : 'Selected Folder');

  const folderId = existingFolderId ?? `fld-${Date.now()}`;
  const nowIso = new Date().toISOString();

  // Index audio files by base name so matching renders in the folder can play
  const audioByBaseName = new Map<string, File>();
  const flpFiles: File[] = [];

  for (const file of files) {
    const ext = getExtension(file.name);
    if (ext === '.flp') {
      flpFiles.push(file);
    } else if (AUDIO_EXTENSIONS.has(ext)) {
      const base = getBaseName(file.name);
      if (!audioByBaseName.has(base)) {
        audioByBaseName.set(base, file);
      }
    }
  }

  const projects: FlProject[] = [];
  for (const flp of flpFiles) {
    const relPath = flp.webkitRelativePath || `${rootFolderName}/${flp.name}`;
    const windowsStylePath = relPath.replace(/\//g, '\\');
    const base = getBaseName(flp.name);
    const matchingAudio = audioByBaseName.get(base) ?? null;
    const previewUrl = matchingAudio ? URL.createObjectURL(matchingAudio) : null;
    const bpm = await tryParseFlpBpm(flp);

    projects.push({
      id: `proj-${folderId}-${encodeURIComponent(relPath)}`,
      fileName: flp.name,
      displayName: flp.name,
      filePath: windowsStylePath,
      folderId,
      categoryId: null,
      tags: [],
      bpm,
      musicalKey: 'C Minor',
      timeSpentMinutes: 0,
      samplesCount: 0,
      modifiedAt: new Date(flp.lastModified || Date.now()).toISOString(),
      lastOpenedAt: null,
      isFavorite: false,
      isArchived: false,
      artworkId: pickArtworkForName(flp.name),
      hasAudioPreview: Boolean(previewUrl),
      previewDurationSeconds: 0,
      previewFilePath: previewUrl,
      waveformPeaks: [],
      notes: '',
    });
  }

  const folder: WatchedFolder = {
    id: folderId,
    label: rootFolderName,
    path: rootFolderName,
    watchEnabled: true,
    lastScannedAt: nowIso,
    projectCount: projects.length,
  };

  return { folder, projects };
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

export async function collectFilesFromDirectoryHandle(
  dirHandle: DirectoryHandleLike,
  prefix = dirHandle.name
): Promise<File[]> {
  const collected: File[] = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file') {
      const file = await (entry as FileHandleLike).getFile();
      Object.defineProperty(file, 'webkitRelativePath', {
        value: `${prefix}/${entry.name}`,
        configurable: true,
      });
      collected.push(file);
    } else if (entry.kind === 'directory') {
      const subFiles = await collectFilesFromDirectoryHandle(
        entry as DirectoryHandleLike,
        `${prefix}/${entry.name}`
      );
      collected.push(...subFiles);
    }
  }
  return collected;
}
