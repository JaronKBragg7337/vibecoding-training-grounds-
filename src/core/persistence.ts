import type { SerializedWorld } from './model';
import type { WorldStore } from './worldStore';

const DATABASE_NAME = 'vibecoding-training-grounds';
const STORE_NAME = 'world-saves';
const DEFAULT_SLOT = 'autosave';

export interface WorldPersistenceAdapter {
  load(slot?: string): Promise<SerializedWorld | undefined>;
  save(world: SerializedWorld, slot?: string): Promise<void>;
  remove(slot?: string): Promise<void>;
}

function validateWorld(value: unknown): SerializedWorld {
  if (!value || typeof value !== 'object') throw new Error('Save data is not an object.');
  const candidate = value as Partial<SerializedWorld>;
  if (candidate.schemaVersion !== 1) throw new Error(`Unsupported world schema: ${String(candidate.schemaVersion)}`);
  if (!Array.isArray(candidate.entities) || !Array.isArray(candidate.behaviors) || !Array.isArray(candidate.relationships)) {
    throw new Error('Save data is missing world collections.');
  }
  if (!candidate.player || !candidate.learning || !candidate.settings || !Array.isArray(candidate.prompts)) {
    throw new Error('Save data is missing player, learning, prompt, or settings state.');
  }
  return structuredClone(candidate as SerializedWorld);
}

export class IndexedDbWorldPersistence implements WorldPersistenceAdapter {
  private database?: Promise<IDBDatabase>;

  async load(slot = DEFAULT_SLOT): Promise<SerializedWorld | undefined> {
    const db = await this.open();
    const value = await new Promise<unknown>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(slot);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not load the world.'));
    });
    return value === undefined ? undefined : validateWorld(value);
  }

  async save(world: SerializedWorld, slot = DEFAULT_SLOT): Promise<void> {
    const db = await this.open();
    const validated = validateWorld(world);
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(validated, slot);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not save the world.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('World save was aborted.'));
    });
  }

  async remove(slot = DEFAULT_SLOT): Promise<void> {
    const db = await this.open();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(slot);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not remove the saved world.'));
    });
  }

  private open(): Promise<IDBDatabase> {
    if (this.database) return this.database;
    this.database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not open local world storage.'));
    });
    return this.database;
  }
}

export class MemoryWorldPersistence implements WorldPersistenceAdapter {
  private saves = new Map<string, SerializedWorld>();

  async load(slot = DEFAULT_SLOT): Promise<SerializedWorld | undefined> {
    const world = this.saves.get(slot);
    return world ? structuredClone(world) : undefined;
  }

  async save(world: SerializedWorld, slot = DEFAULT_SLOT): Promise<void> {
    this.saves.set(slot, validateWorld(world));
  }

  async remove(slot = DEFAULT_SLOT): Promise<void> {
    this.saves.delete(slot);
  }
}

export function createPersistence(): WorldPersistenceAdapter {
  return typeof indexedDB === 'undefined' ? new MemoryWorldPersistence() : new IndexedDbWorldPersistence();
}

export async function hydrateStore(store: WorldStore, persistence: WorldPersistenceAdapter): Promise<boolean> {
  store.setSaveState('loading');
  try {
    const saved = await persistence.load();
    if (saved) store.hydrate(saved);
    else store.setSaveState('saved');
    return Boolean(saved);
  } catch (error) {
    console.error('World hydration failed', error);
    store.setSaveState('error');
    return false;
  }
}

export function attachAutosave(
  store: WorldStore,
  persistence: WorldPersistenceAdapter,
  delay = 700,
): () => void {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  let queued = false;

  const save = async (): Promise<void> => {
    if (saving) {
      queued = true;
      return;
    }
    saving = true;
    store.setSaveState('saving');
    try {
      await persistence.save(store.serialize());
      store.setSaveState('saved');
    } catch (error) {
      console.error('World autosave failed', error);
      store.setSaveState('error');
    } finally {
      saving = false;
      if (queued) {
        queued = false;
        void save();
      }
    }
  };

  const schedule = (): void => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => void save(), delay);
  };
  store.setPersistListener(schedule);
  const interval = setInterval(() => void save(), 8000);

  return () => {
    if (timeout) clearTimeout(timeout);
    clearInterval(interval);
    store.setPersistListener(() => undefined);
  };
}

export function exportWorldJson(store: WorldStore): string {
  return JSON.stringify(store.serialize(), null, 2);
}

export function importWorldJson(source: string): SerializedWorld {
  return validateWorld(JSON.parse(source) as unknown);
}
