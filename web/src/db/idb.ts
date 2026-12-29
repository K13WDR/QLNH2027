import type { AllSheetsData, SheetName, SyncOperation } from '../types/schema';
import { ALL_SHEET_NAMES } from '../types/schema';

const DB_NAME = 'winter_mountaineering_pwa_db';
const DB_VERSION = 2;
const STORE_SHEETS = 'sheets';
const STORE_QUEUE = 'syncQueue';
const STORE_META = 'meta';
const STORE_MEDIA = 'mediaCache';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SHEETS)) {
        db.createObjectStore(STORE_SHEETS);
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'opId' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA);
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  return dbPromise;
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllSheetsFromIDB(): Promise<AllSheetsData | null> {
  const db = await openDB();
  const tx = db.transaction(STORE_SHEETS, 'readonly');
  const store = tx.objectStore(STORE_SHEETS);

  const entries = await Promise.all(
    ALL_SHEET_NAMES.map(async (name) => {
      const value = await reqPromise(store.get(name));
      return [name, value] as const;
    }),
  );

  const hasAny = entries.some(([, val]) => Array.isArray(val));
  if (!hasAny) return null;

  const result = {} as Record<SheetName, unknown[]>;
  for (const [name, val] of entries) {
    result[name] = Array.isArray(val) ? val : [];
  }
  return result as unknown as AllSheetsData;
}

export async function saveAllSheetsToIDB(data: AllSheetsData): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_SHEETS, 'readwrite');
  const store = tx.objectStore(STORE_SHEETS);

  for (const name of ALL_SHEET_NAMES) {
    store.put(data[name] ?? [], name);
  }

  await txDone(tx);
}

export async function saveSingleSheetToIDB<K extends SheetName>(
  sheet: K,
  rows: AllSheetsData[K],
): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_SHEETS, 'readwrite');
  tx.objectStore(STORE_SHEETS).put(rows, sheet);
  await txDone(tx);
}

export async function loadSyncQueue(): Promise<SyncOperation[]> {
  const db = await openDB();
  const tx = db.transaction(STORE_QUEUE, 'readonly');
  const all = await reqPromise<SyncOperation[]>(tx.objectStore(STORE_QUEUE).getAll());
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function replaceSyncQueue(ops: SyncOperation[]): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_QUEUE, 'readwrite');
  const store = tx.objectStore(STORE_QUEUE);
  store.clear();
  for (const op of ops) {
    store.put(op);
  }
  await txDone(tx);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await openDB();
  const tx = db.transaction(STORE_META, 'readonly');
  return reqPromise<T | undefined>(tx.objectStore(STORE_META).get(key));
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put(value, key);
  await txDone(tx);
}

export async function getMediaFromIDB(mediaKey: string): Promise<string | undefined> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readonly');
  return reqPromise<string | undefined>(tx.objectStore(STORE_MEDIA).get(mediaKey));
}

export async function saveMediaToIDB(mediaKey: string, dataUrl: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  tx.objectStore(STORE_MEDIA).put(dataUrl, mediaKey);
  await txDone(tx);
}

export async function loadAllMediaFromIDB(): Promise<Record<string, string>> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readonly');
  const store = tx.objectStore(STORE_MEDIA);
  const [keys, values] = await Promise.all([
    reqPromise<IDBValidKey[]>(store.getAllKeys()),
    reqPromise<string[]>(store.getAll()),
  ]);
  const map: Record<string, string> = {};
  for (let i = 0; i < keys.length; i++) {
    const k = String(keys[i]);
    if (typeof values[i] === 'string' && values[i]) {
      map[k] = values[i];
    }
  }
  return map;
}

export async function clearAllIDBData(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORE_SHEETS, STORE_QUEUE, STORE_META, STORE_MEDIA], 'readwrite');
  tx.objectStore(STORE_SHEETS).clear();
  tx.objectStore(STORE_QUEUE).clear();
  tx.objectStore(STORE_META).clear();
  tx.objectStore(STORE_MEDIA).clear();
  await txDone(tx);
}
