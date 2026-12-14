import { INITIAL_DATABASE } from '../data/initialDatabase';
import type { StudioVaultDatabase } from '../types/project';
import { electronBridge } from './electronBridge';

const LOCAL_STORAGE_KEY = 'studiovault.metadata.v2';

export async function loadStudioVaultDatabase(): Promise<StudioVaultDatabase> {
  if (electronBridge.isElectronRuntime) {
    const nativeDb = await electronBridge.loadDatabase();
    if (nativeDb) {
      return nativeDb;
    }
  }

  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return structuredClone(INITIAL_DATABASE);
    }
    const parsed = JSON.parse(raw) as StudioVaultDatabase;
    if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.categories)) {
      return structuredClone(INITIAL_DATABASE);
    }
    return parsed;
  } catch {
    return structuredClone(INITIAL_DATABASE);
  }
}

export async function saveStudioVaultDatabase(database: StudioVaultDatabase): Promise<void> {
  const nextDb: StudioVaultDatabase = {
    ...database,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextDb));
  } catch {
    // Ignore storage quota errors cleanly
  }

  if (electronBridge.isElectronRuntime) {
    await electronBridge.saveDatabase(nextDb);
  }
}

export async function clearStudioVaultDatabase(): Promise<StudioVaultDatabase> {
  const fresh = structuredClone(INITIAL_DATABASE);
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  await saveStudioVaultDatabase(fresh);
  return fresh;
}
