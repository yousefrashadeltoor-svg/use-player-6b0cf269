"use client";

/**
 * Origin Private File System (OPFS) + Persistent Storage API engine.
 * Stores files securely in the browser's native high-speed sandboxed filesystem
 * يُستخدم كوجهة تخزين اختيارية للاستيراد (مع كتابة متدفقة وتقدم حقيقي).
 */

const MEDIA_DIR = "musicbox_media";
const COVERS_DIR = "musicbox_covers";

export interface OpfsEntryInfo {
  name: string;
  path: string;
  sizeBytes: number;
  lastModified: number;
  type: string;
}

export interface StorageEstimateInfo {
  supported: boolean;
  opfsSupported: boolean;
  persisted: boolean;
  usageBytes: number;
  quotaBytes: number;
  usagePercent: number;
  opfsFileCount: number;
  opfsTotalBytes: number;
}

const objectUrlCache = new Map<string, string>();

export function isOpfsSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "storage" in navigator &&
    typeof navigator.storage.getDirectory === "function"
  );
}

async function getSubDir(dirName: string): Promise<FileSystemDirectoryHandle> {
  if (!isOpfsSupported()) {
    throw new Error("OPFS is not supported in this browser.");
  }
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(dirName, { create: true });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    const already = await navigator.storage.persisted();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isStoragePersisted(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persisted) return false;
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}

export async function saveFileToOpfs(
  key: string,
  data: Blob | File | ArrayBuffer,
  bucket: "media" | "covers" = "media"
): Promise<string> {
  const dirName = bucket === "covers" ? COVERS_DIR : MEDIA_DIR;
  const dir = await getSubDir(dirName);
  const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, "_");
  const fileHandle = await dir.getFileHandle(safeKey, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(data);
  await writable.close();

  const fullPath = `${dirName}/${safeKey}`;
  const old = objectUrlCache.get(fullPath);
  if (old) {
    URL.revokeObjectURL(old);
    objectUrlCache.delete(fullPath);
  }
  return fullPath;
}

export async function readFileFromOpfs(opfsPath: string): Promise<File | null> {
  if (!isOpfsSupported()) return null;
  try {
    const [dirName, ...rest] = opfsPath.split("/");
    const fileName = rest.join("/");
    if (!dirName || !fileName) return null;
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(dirName, { create: false });
    const fh = await dir.getFileHandle(fileName, { create: false });
    return await fh.getFile();
  } catch {
    return null;
  }
}

export async function getOpfsObjectUrl(opfsPath: string): Promise<string | null> {
  const cached = objectUrlCache.get(opfsPath);
  if (cached) return cached;
  const file = await readFileFromOpfs(opfsPath);
  if (!file) return null;
  const url = URL.createObjectURL(file);
  objectUrlCache.set(opfsPath, url);
  return url;
}

export async function deleteFileFromOpfs(opfsPath: string): Promise<boolean> {
  if (!isOpfsSupported()) return false;
  try {
    const [dirName, ...rest] = opfsPath.split("/");
    const fileName = rest.join("/");
    if (!dirName || !fileName) return false;
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(dirName, { create: false });
    await dir.removeEntry(fileName);
    const cached = objectUrlCache.get(opfsPath);
    if (cached) {
      URL.revokeObjectURL(cached);
      objectUrlCache.delete(opfsPath);
    }
    return true;
  } catch {
    return false;
  }
}

export async function listOpfsFiles(): Promise<OpfsEntryInfo[]> {
  if (!isOpfsSupported()) return [];
  const entries: OpfsEntryInfo[] = [];
  for (const dirName of [MEDIA_DIR, COVERS_DIR]) {
    try {
      const dir = await getSubDir(dirName);
      // @ts-expect-error - FileSystemDirectoryHandle async iterator is standard in modern browsers
      for await (const [name, handle] of dir.entries()) {
        if (handle.kind === "file") {
          const f = await (handle as FileSystemFileHandle).getFile();
          entries.push({
            name,
            path: `${dirName}/${name}`,
            sizeBytes: f.size,
            lastModified: f.lastModified,
            type: f.type || "application/octet-stream",
          });
        }
      }
    } catch {
      // ignore if directory does not exist
    }
  }
  return entries.sort((a, b) => b.lastModified - a.lastModified);
}

export async function clearAllOpfsFiles(): Promise<void> {
  if (!isOpfsSupported()) return;
  const root = await navigator.storage.getDirectory();
  for (const dirName of [MEDIA_DIR, COVERS_DIR]) {
    try {
      await root.removeEntry(dirName, { recursive: true });
    } catch {
      // ignore
    }
  }
  for (const url of objectUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  objectUrlCache.clear();
}

export async function getStorageEstimateInfo(): Promise<StorageEstimateInfo> {
  const opfsSupported = isOpfsSupported();
  const supported = typeof navigator !== "undefined" && !!navigator.storage?.estimate;
  let usageBytes = 0;
  let quotaBytes = 0;
  let persisted = false;

  if (supported) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? 0;
      quotaBytes = est.quota ?? 0;
    } catch {
      // ignore
    }
    persisted = await isStoragePersisted();
  }

  const files = opfsSupported ? await listOpfsFiles() : [];
  const opfsTotalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);
  const usagePercent = quotaBytes > 0 ? Math.min(100, (usageBytes / quotaBytes) * 100) : 0;

  return {
    supported,
    opfsSupported,
    persisted,
    usageBytes,
    quotaBytes,
    usagePercent,
    opfsFileCount: files.length,
    opfsTotalBytes,
  };
}

/**
 * كتابة متدفقة إلى OPFS بأجزاء (لا تُحمَّل الملفات الكبيرة في الذاكرة) مع تقدم فعلي وإمكانية الإلغاء.
 */
export async function saveFileToOpfsStreaming(
  key: string,
  file: File,
  onBytes: (delta: number) => void,
  opts: { signal?: AbortSignal; waitIfPaused?: () => Promise<void> } = {}
): Promise<string> {
  const dir = await getSubDir(MEDIA_DIR);
  const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, "_");
  const fileHandle = await dir.getFileHandle(safeKey, { create: true });
  const writable = await fileHandle.createWritable();
  const CHUNK = 4 * 1024 * 1024;
  try {
    for (let off = 0; off < file.size; off += CHUNK) {
      if (opts.waitIfPaused) await opts.waitIfPaused();
      if (opts.signal?.aborted) throw new DOMException("Import canceled", "AbortError");
      const part = file.slice(off, Math.min(file.size, off + CHUNK));
      await writable.write(part);
      onBytes(part.size);
    }
    await writable.close();
  } catch (e) {
    try {
      await writable.abort();
    } catch {
      /* ignore */
    }
    try {
      await dir.removeEntry(safeKey);
    } catch {
      /* ignore */
    }
    throw e;
  }
  return `${MEDIA_DIR}/${safeKey}`;
}

export async function listOpfsRaw(): Promise<Array<{ path: string; name: string; sizeBytes: number; kind: string }>> {
  if (!isOpfsSupported()) return [];
  const out: Array<{ path: string; name: string; sizeBytes: number; kind: string }> = [];
  const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
    // @ts-expect-error async iterator is standard in modern browsers
    for await (const [name, handle] of dir.entries()) {
      const p = prefix ? `${prefix}/${name}` : name;
      if (handle.kind === "file") {
        const f = await (handle as FileSystemFileHandle).getFile();
        out.push({ path: p, name, sizeBytes: f.size, kind: "file" });
      } else {
        await walk(handle as FileSystemDirectoryHandle, p);
      }
    }
  };
  try {
    await walk(await navigator.storage.getDirectory(), "");
  } catch {
    /* ignore */
  }
  return out;
}

export async function deleteOpfsRawPath(path: string): Promise<boolean> {
  if (!isOpfsSupported()) return false;
  try {
    const parts = path.split("/").filter(Boolean);
    let dir = await navigator.storage.getDirectory();
    for (let i = 0; i < parts.length - 1; i++) dir = await dir.getDirectoryHandle(parts[i]);
    await dir.removeEntry(parts[parts.length - 1], { recursive: true });
    return true;
  } catch {
    return false;
  }
}
