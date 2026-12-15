"use client";

/**
 * USE PLAYER — IndexedDB core.
 * قاعدة البيانات المحلية الوحيدة للتطبيق (بدون أي خادم). كل المخازن هنا.
 */

export const DB_NAME = "use-player-db";
export const DB_VERSION = 2;

export const STORES = {
  kv: "kv",
  media: "media",
  folders: "folders",
  playlists: "playlists",
  bookmarks: "bookmarks",
  linkedDirs: "linkeddirs",
  history: "history",
  aiMessages: "aimsgs",
  blobs: "blobs",
  covers: "covers",
  handles: "handles",
  diagnostics: "diagnostics",
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unsupported"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const keyed: Record<string, string> = {
        [STORES.kv]: "key",
        [STORES.media]: "id",
        [STORES.folders]: "id",
        [STORES.playlists]: "id",
        [STORES.bookmarks]: "id",
        [STORES.linkedDirs]: "id",
        [STORES.history]: "id",
        [STORES.aiMessages]: "id",
        [STORES.blobs]: "key",
        [STORES.covers]: "key",
        [STORES.handles]: "id",
        [STORES.diagnostics]: "id",
      };
      for (const [name, keyPath] of Object.entries(keyed)) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath });
          if (name === STORES.blobs) store.createIndex("mediaId", "mediaId", { unique: false });
        }
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("IndexedDB open failed"));
    };
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
  });
}

export async function idbGetAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return wrap<T[]>(db.transaction(store, "readonly").objectStore(store).getAll() as IDBRequest<T[]>);
}

export async function idbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await openDb();
  return wrap<T | undefined>(db.transaction(store, "readonly").objectStore(store).get(key) as IDBRequest<T | undefined>);
}

export async function idbPut<T>(store: StoreName, value: T): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).put(value);
  await txDone(tx);
}

export async function idbPutMany<T>(store: StoreName, values: T[]): Promise<void> {
  if (values.length === 0) return;
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  await txDone(tx);
}

export async function idbDelete(store: StoreName, key: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).delete(key);
  await txDone(tx);
}

export async function idbDeleteMany(store: StoreName, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  const os = tx.objectStore(store);
  for (const k of keys) os.delete(k);
  await txDone(tx);
}

export async function idbClear(store: StoreName): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).clear();
  await txDone(tx);
}

export async function idbCount(store: StoreName): Promise<number> {
  const db = await openDb();
  return wrap<number>(db.transaction(store, "readonly").objectStore(store).count());
}

export async function idbGetAllKeys(store: StoreName): Promise<string[]> {
  const db = await openDb();
  const keys = await wrap<IDBValidKey[]>(db.transaction(store, "readonly").objectStore(store).getAllKeys());
  return keys.map(String);
}

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const row = await idbGet<{ key: string; value: T }>(STORES.kv, key);
  return row ? row.value : fallback;
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  await idbPut(STORES.kv, { key, value });
}

/** Chunked blob storage — يخزّن الملف على شكل أجزاء ليتقدّم الاستيراد فعلياً ولا يُحمَّل الملف كله في الذاكرة. */
export const BLOB_CHUNK_BYTES = 8 * 1024 * 1024;

export interface BlobChunkRow {
  key: string;
  mediaId: string;
  n: number;
  blob: Blob;
}

export function blobKey(mediaId: string, n: number): string {
  return `${mediaId}#${String(n).padStart(6, "0")}`;
}

export async function putBlobChunk(mediaId: string, n: number, blob: Blob): Promise<void> {
  await idbPut<BlobChunkRow>(STORES.blobs, { key: blobKey(mediaId, n), mediaId, n, blob });
}

export async function getBlobChunks(mediaId: string): Promise<Blob[]> {
  const db = await openDb();
  const idx = db.transaction(STORES.blobs, "readonly").objectStore(STORES.blobs).index("mediaId");
  const rows = await wrap<BlobChunkRow[]>(idx.getAll(IDBKeyRange.only(mediaId)) as IDBRequest<BlobChunkRow[]>);
  return rows.sort((a, b) => a.n - b.n).map((r) => r.blob);
}

export async function countBlobChunks(mediaId: string): Promise<number> {
  const db = await openDb();
  const idx = db.transaction(STORES.blobs, "readonly").objectStore(STORES.blobs).index("mediaId");
  return wrap<number>(idx.count(IDBKeyRange.only(mediaId)));
}

export async function deleteBlobChunks(mediaId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.blobs, "readwrite");
  const idx = tx.objectStore(STORES.blobs).index("mediaId");
  const keysReq = idx.getAllKeys(IDBKeyRange.only(mediaId));
  keysReq.onsuccess = () => {
    for (const k of keysReq.result) tx.objectStore(STORES.blobs).delete(k);
  };
  await txDone(tx);
}

export async function blobSizeBytes(): Promise<{ bytes: number; chunks: number }> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    let bytes = 0;
    let chunks = 0;
    const req = db.transaction(STORES.blobs, "readonly").objectStore(STORES.blobs).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (c) {
        bytes += (c.value as BlobChunkRow).blob.size;
        chunks++;
        c.continue();
      } else resolve({ bytes, chunks });
    };
    req.onerror = () => reject(req.error);
  });
}

export function genId(prefix = "id"): string {
  const raw =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return `${prefix}_${raw}`;
}
