import type { StudioVaultDatabase } from '../types/project';

export const INITIAL_DATABASE: StudioVaultDatabase = {
  schemaVersion: 1,
  updatedAt: new Date(0).toISOString(),
  categories: [],
  watchedFolders: [],
  settings: {
    flStudioExecutablePath: 'C:\\Program Files\\Image-Line\\FL Studio 2024\\FL64.exe',
    previewOutputDirectory: '',
    archiveOutputDirectory: '',
    autoScanOnLaunch: true,
    watchFileSystemChanges: true,
    defaultViewMode: 'grid',
  },
  projects: [],
};
