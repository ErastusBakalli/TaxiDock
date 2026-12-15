import { create } from 'zustand';
import type { Language } from './phrases';

export type Settings = {
  name: string;
  driver: Language;
  passenger: Language;
  theme: 'dark' | 'light';
  driving: boolean;
  microphone: boolean;
  qrEnabled: boolean;
};
const defaults: Settings = {
  name: '', driver: 'sq', passenger: 'en', theme: 'dark', driving: false, microphone: false, qrEnabled: true,
};

let connection: Promise<IDBDatabase> | undefined;
function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('taxidock', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('preferences');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      connection = undefined;
      reject(request.error);
    };
  });
  return connection;
}

async function access<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('preferences', mode);
    const result = operation(transaction.objectStore('preferences'));
    transaction.oncomplete = () => resolve(result.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

type Store = {
  settings: Settings;
  ready: boolean;
  storageIssue: string;
  revision: number;
  update(patch: Partial<Settings>): void;
  reset(): Promise<boolean>;
};

let pending: Promise<void> = Promise.resolve();
export const useDriver = create<Store>((set, get) => ({
  settings: defaults,
  ready: false,
  storageIssue: '',
  revision: 0,
  update(patch) {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    pending = pending.then(async () => {
      try {
        // Consent applies only to the current app visit.
        await access('readwrite', (store) => store.put({ ...settings, microphone: false }, 'settings'));
        set({ storageIssue: '' });
      } catch {
        set({ storageIssue: 'Preferences could not be saved on this device.' });
      }
    });
  },
  async reset() {
    let cleared = false;
    const deletion = pending.then(async () => {
      try {
        await access('readwrite', (store) => store.clear());
        set(({ revision }) => ({ settings: defaults, revision: revision + 1, storageIssue: '' }));
        cleared = true;
      } catch {
        set({ storageIssue: 'Local data could not be cleared. Try again or clear this site’s data in your browser.' });
      }
    });
    pending = deletion;
    await deletion;
    return cleared;
  },
}));

let hydration: Promise<void> | undefined;
export function hydrateSettings() {
  hydration ??= (async () => {
    try {
      const stored = await access<Partial<Settings> | undefined>('readonly', (store) => store.get('settings'));
      useDriver.setState({ settings: { ...defaults, ...stored, microphone: false }, ready: true });
    } catch {
      useDriver.setState({ ready: true, storageIssue: 'Device storage is unavailable. Preferences will last for this visit.' });
    }
  })();
  return hydration;
}
