export type ArtworkPresetId =
  | 'moon-clouds'
  | 'misty-peaks'
  | 'palm-twilight'
  | 'pine-forest'
  | 'rainy-window'
  | 'starry-moon'
  | 'rainy-street'
  | 'cherry-blossom'
  | 'golden-field'
  | 'night-studio'
  | 'dusk-horizon'
  | 'violet-mist';

export type CategoryColorToken =
  | 'slate'
  | 'amber'
  | 'emerald'
  | 'blue'
  | 'violet'
  | 'rose'
  | 'cyan';

export interface ProjectCategory {
  id: string;
  name: string;
  color: CategoryColorToken;
  createdAt: string;
}

export interface FlProject {
  id: string;
  fileName: string;
  displayName: string;
  filePath: string;
  folderId: string;
  categoryId: string | null;
  tags: string[];
  bpm: number;
  musicalKey: string;
  timeSpentMinutes: number;
  samplesCount: number;
  modifiedAt: string;
  lastOpenedAt: string | null;
  isFavorite: boolean;
  isArchived: boolean;
  artworkId: ArtworkPresetId;
  hasAudioPreview: boolean;
  previewDurationSeconds: number;
  previewFilePath: string | null;
  waveformPeaks: number[];
  notes: string;
}

export interface WatchedFolder {
  id: string;
  path: string;
  label: string;
  watchEnabled: boolean;
  lastScannedAt: string | null;
  projectCount: number;
}

export interface AppSettings {
  flStudioExecutablePath: string;
  previewOutputDirectory: string;
  archiveOutputDirectory: string;
  autoScanOnLaunch: boolean;
  watchFileSystemChanges: boolean;
  defaultViewMode: ViewMode;
}

export interface StudioVaultDatabase {
  schemaVersion: number;
  updatedAt: string;
  projects: FlProject[];
  categories: ProjectCategory[];
  watchedFolders: WatchedFolder[];
  settings: AppSettings;
}

export type ViewMode = 'grid' | 'list';

export type PrimaryRailSection = 'library' | 'archive' | 'favorites' | 'settings';

export type LibraryFilterSelection =
  | { type: 'all' }
  | { type: 'favorites' }
  | { type: 'recent' }
  | { type: 'archived' }
  | { type: 'folder'; folderId: string }
  | { type: 'category'; categoryId: string };

export type SortField = 'modifiedAt' | 'displayName' | 'bpm' | 'timeSpentMinutes';
export type SortDirection = 'asc' | 'desc';

export interface AudioPlaybackState {
  activeProjectId: string | null;
  isPlaying: boolean;
  currentTimeSeconds: number;
  durationSeconds: number;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  isRepeat: boolean;
}
