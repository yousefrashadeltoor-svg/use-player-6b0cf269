"use client";

/**
 * USE PLAYER — الوصول المباشر لملفات الجهاز (File System Access API).
 * يتم حفظ الـ Handles داخل IndexedDB (مخزن handles) لتبقى الصلاحية بعد إعادة فتح التطبيق.
 * إذا سُحبت الصلاحية أو حُذف المجلد، تختفي ملفاته من التطبيق تلقائياً (تُحفظ بياناتها ولا تُحذف).
 */

import { STORES, idbDelete, idbGetAll, idbPut } from "@/lib/local-api/idb";

export interface ScannedLocalFile {
  file: File;
  relativePath: string;
  handle: FileSystemFileHandle;
}

export type HandleState = "granted" | "prompt" | "denied" | "missing" | "unknown";

interface HandleRecord {
  id: string;
  kind: "directory" | "file";
  name: string;
  handle: FileSystemDirectoryHandle | FileSystemFileHandle;
  savedAt: string;
}

const directoryHandles = new Map<string, FileSystemDirectoryHandle>();
const singleFileHandles = new Map<string, FileSystemFileHandle>();
const fileHandlesByPath = new Map<string, FileSystemFileHandle>();
const localBlobUrls = new Map<string, string>();
const handleStates = new Map<string, HandleState>();

type FsPermissionDescriptor = { mode?: "read" | "readwrite" };
type ExtendedHandle = (FileSystemDirectoryHandle | FileSystemFileHandle) & {
  queryPermission?: (desc?: FsPermissionDescriptor) => Promise<PermissionState>;
  requestPermission?: (desc?: FsPermissionDescriptor) => Promise<PermissionState>;
  entries?: () => AsyncIterable<[string, FileSystemHandle]>;
};

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

export function isFilePickerSupported(): boolean {
  return typeof window !== "undefined" && "showOpenFilePicker" in window;
}

export async function pickLocalDirectory(
  mode: "read" | "readwrite" = "readwrite",
  id?: string
): Promise<FileSystemDirectoryHandle | null> {
  if (!isFileSystemAccessSupported()) return null;
  try {
    const picker = (window as unknown as {
      showDirectoryPicker: (opts?: { mode?: "read" | "readwrite"; id?: string }) => Promise<FileSystemDirectoryHandle>;
    }).showDirectoryPicker;
    return await picker({ mode, id: id ? id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || undefined : undefined });
  } catch {
    return null;
  }
}

/** يفتح ملفات الجهاز مباشرة (بدون نسخ) ويحفظ الـ handles في IndexedDB. */
export async function pickLocalFiles(): Promise<Array<{ id: string; file: File; handle: FileSystemFileHandle }>> {
  if (!isFilePickerSupported()) return [];
  try {
    const picker = (window as unknown as {
      showOpenFilePicker: (opts?: { multiple?: boolean }) => Promise<FileSystemFileHandle[]>;
    }).showOpenFilePicker;
    const handles = await picker({ multiple: true });
    const out: Array<{ id: string; file: File; handle: FileSystemFileHandle }> = [];
    for (const h of handles) {
      const id = `fh_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      const file = await h.getFile();
      singleFileHandles.set(id, h);
      handleStates.set(id, "granted");
      await idbPut<HandleRecord>(STORES.handles, { id, kind: "file", name: h.name, handle: h, savedAt: new Date().toISOString() });
      out.push({ id, file, handle: h });
    }
    return out;
  } catch {
    return [];
  }
}

export async function registerDirectoryHandle(linkedDirId: string, handle: FileSystemDirectoryHandle) {
  directoryHandles.set(linkedDirId, handle);
  handleStates.set(linkedDirId, "granted");
  try {
    await idbPut<HandleRecord>(STORES.handles, { id: linkedDirId, kind: "directory", name: handle.name, handle, savedAt: new Date().toISOString() });
  } catch (e) {
    console.warn("تعذر حفظ صلاحية المجلد في IndexedDB", e);
  }
}

export async function removeStoredHandle(id: string) {
  directoryHandles.delete(id);
  singleFileHandles.delete(id);
  handleStates.delete(id);
  for (const k of Array.from(fileHandlesByPath.keys())) if (k.startsWith(`${id}::`)) fileHandlesByPath.delete(k);
  for (const [k, u] of Array.from(localBlobUrls.entries())) {
    if (k.startsWith(`${id}::`)) {
      URL.revokeObjectURL(u);
      localBlobUrls.delete(k);
    }
  }
  await idbDelete(STORES.handles, id).catch(() => {});
}

async function queryState(handle: FileSystemDirectoryHandle | FileSystemFileHandle, mode: "read" | "readwrite" = "read"): Promise<HandleState> {
  const ext = handle as ExtendedHandle;
  try {
    const p = ext.queryPermission ? await ext.queryPermission({ mode }) : "granted";
    if (p === "denied") return "denied";
    if (p === "prompt") return "prompt";
    // تأكد أن المجلد/الملف ما زال موجوداً
    if (handle.kind === "directory" && ext.entries) {
      const it = ext.entries()[Symbol.asyncIterator]();
      await it.next();
    } else if (handle.kind === "file") {
      await (handle as FileSystemFileHandle).getFile();
    }
    return "granted";
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (name === "NotFoundError") return "missing";
    if (name === "NotAllowedError" || name === "SecurityError") return "denied";
    return "unknown";
  }
}

/** تُستدعى عند بدء التشغيل: تستعيد كل الـ handles المحفوظة وتحسب حالتها. */
export async function restoreHandles(): Promise<Record<string, HandleState>> {
  try {
    const rows = await idbGetAll<HandleRecord>(STORES.handles);
    for (const r of rows) {
      if (r.kind === "directory") directoryHandles.set(r.id, r.handle as FileSystemDirectoryHandle);
      else singleFileHandles.set(r.id, r.handle as FileSystemFileHandle);
      handleStates.set(r.id, await queryState(r.handle));
    }
  } catch (e) {
    console.warn("restoreHandles failed", e);
  }
  return Object.fromEntries(handleStates);
}

export async function refreshHandleStates(): Promise<Record<string, HandleState>> {
  for (const [id, h] of directoryHandles) handleStates.set(id, await queryState(h));
  for (const [id, h] of singleFileHandles) handleStates.set(id, await queryState(h));
  return Object.fromEntries(handleStates);
}

export function getHandleState(id: string): HandleState {
  return handleStates.get(id) ?? "missing";
}

/** المصادر التي سُحبت صلاحيتها أو اختفت: ملفاتها تُخفى من التطبيق. */
export function getUnavailableLinkedIds(): Set<string> {
  const out = new Set<string>();
  for (const [id, s] of handleStates) if (s === "denied" || s === "missing") out.add(id);
  return out;
}

export function hasKnownHandle(id: string): boolean {
  return directoryHandles.has(id) || singleFileHandles.has(id);
}

/** يطلب/يجدد الصلاحية (يجب استدعاؤها من نقرة مستخدم). */
export async function requestHandlePermission(id: string, mode: "read" | "readwrite" = "read"): Promise<boolean> {
  const h = directoryHandles.get(id) ?? singleFileHandles.get(id);
  if (!h) return false;
  const ext = h as ExtendedHandle;
  try {
    const q = ext.queryPermission ? await ext.queryPermission({ mode }) : "granted";
    const res = q === "granted" ? "granted" : ext.requestPermission ? await ext.requestPermission({ mode }) : "denied";
    handleStates.set(id, res === "granted" ? await queryState(h, mode) : res === "denied" ? "denied" : "prompt");
    return res === "granted";
  } catch {
    handleStates.set(id, "denied");
    return false;
  }
}

export function isDirectoryHandleActive(linkedDirId: string): boolean {
  return getHandleState(linkedDirId) === "granted";
}

export function getActiveLinkedDirIds(): string[] {
  return Array.from(handleStates.entries()).filter(([, s]) => s === "granted").map(([id]) => id);
}

export async function ensureHandlePermission(
  handle: FileSystemDirectoryHandle,
  mode: "read" | "readwrite" = "read"
): Promise<boolean> {
  const ext = handle as ExtendedHandle;
  if (!ext.queryPermission) return true;
  const current = await ext.queryPermission({ mode });
  if (current === "granted") return true;
  if (ext.requestPermission) return (await ext.requestPermission({ mode })) === "granted";
  return false;
}

const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "$RECYCLE.BIN", "System Volume Information", "__MACOSX"]);

export async function scanDirectoryRecursive(
  dirHandle: FileSystemDirectoryHandle,
  linkedDirId: string,
  prefix = "",
  maxFiles = 5000,
  acc: ScannedLocalFile[] = [],
  onProgress?: (count: number, name: string) => void
): Promise<ScannedLocalFile[]> {
  const ext = dirHandle as ExtendedHandle;
  if (!ext.entries) return acc;

  for await (const [name, handle] of ext.entries()) {
    if (acc.length >= maxFiles) break;
    if (name.startsWith(".")) continue;
    const relPath = prefix ? `${prefix}/${name}` : name;

    if (handle.kind === "file") {
      try {
        const fh = handle as FileSystemFileHandle;
        const file = await fh.getFile();
        fileHandlesByPath.set(`${linkedDirId}::${relPath}`, fh);
        acc.push({ file, relativePath: relPath, handle: fh });
        onProgress?.(acc.length, name);
      } catch {
        // skip unreadable system file
      }
    } else if (handle.kind === "directory" && !SKIP_DIRS.has(name)) {
      await scanDirectoryRecursive(handle as FileSystemDirectoryHandle, linkedDirId, relPath, maxFiles, acc, onProgress);
    }
  }

  return acc;
}

async function resolveFileHandle(linkedDirId: string, relativePath: string): Promise<FileSystemFileHandle | null> {
  const single = singleFileHandles.get(linkedDirId);
  if (single) return handleStates.get(linkedDirId) === "granted" ? single : null;

  const key = `${linkedDirId}::${relativePath}`;
  const cached = fileHandlesByPath.get(key);
  if (cached) return cached;

  const root = directoryHandles.get(linkedDirId);
  if (!root) return null;

  try {
    const parts = relativePath.split("/").filter(Boolean);
    let curr: FileSystemDirectoryHandle = root;
    for (let i = 0; i < parts.length - 1; i++) {
      curr = await curr.getDirectoryHandle(parts[i], { create: false });
    }
    const fh = await curr.getFileHandle(parts[parts.length - 1], { create: false });
    fileHandlesByPath.set(key, fh);
    return fh;
  } catch {
    return null;
  }
}

export async function getLocalFileObjectUrl(linkedDirId: string, relativePath: string): Promise<string | null> {
  const key = `${linkedDirId}::${relativePath}`;
  const cachedUrl = localBlobUrls.get(key);
  if (cachedUrl) return cachedUrl;

  const fh = await resolveFileHandle(linkedDirId, relativePath);
  if (!fh) return null;
  try {
    const file = await fh.getFile();
    const url = URL.createObjectURL(file);
    localBlobUrls.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export async function getLocalFileBlob(linkedDirId: string, relativePath: string): Promise<File | null> {
  const fh = await resolveFileHandle(linkedDirId, relativePath);
  if (!fh) return null;
  try {
    return await fh.getFile();
  } catch {
    return null;
  }
}

/** يحاول حذف الملف الأصلي من الجهاز (يحتاج صلاحية readwrite وموافقة المستخدم). */
export async function deleteLocalOriginal(linkedDirId: string, relativePath: string): Promise<boolean> {
  const root = directoryHandles.get(linkedDirId);
  if (!root) return false;
  try {
    const ok = await ensureHandlePermission(root, "readwrite");
    if (!ok) return false;
    const parts = relativePath.split("/").filter(Boolean);
    let curr: FileSystemDirectoryHandle = root;
    for (let i = 0; i < parts.length - 1; i++) curr = await curr.getDirectoryHandle(parts[i]);
    await curr.removeEntry(parts[parts.length - 1]);
    fileHandlesByPath.delete(`${linkedDirId}::${relativePath}`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Generates a lightweight thumbnail JPEG data URL for an image or video File
 * purely in-browser so local-handle & OPFS files display real thumbnails in the 3D Folders UI!
 */
export async function extractClientThumbnail(file: File, category: string): Promise<{
  thumbnailBlob?: Blob;
  width?: number;
  height?: number;
  durationSec?: number;
}> {
  if (typeof document === "undefined") return {};

  if (category === "image") {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(w, h, 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(url);
              resolve({ thumbnailBlob: blob ?? undefined, width: w, height: h });
            },
            "image/jpeg",
            0.82
          );
        } else {
          URL.revokeObjectURL(url);
          resolve({ width: w, height: h });
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({});
      };
      img.src = url;
    });
  }

  if (category === "video") {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;
      let done = false;
      const finish = (res: { thumbnailBlob?: Blob; width?: number; height?: number; durationSec?: number }) => {
        if (done) return;
        done = true;
        URL.revokeObjectURL(url);
        video.src = "";
        resolve(res);
      };
      const timer = setTimeout(() => finish({}), 5000);
      video.onloadedmetadata = () => {
        const target = Math.min(2, (video.duration || 0) * 0.2);
        try {
          video.currentTime = target;
        } catch {
          clearTimeout(timer);
          finish({ width: video.videoWidth, height: video.videoHeight, durationSec: video.duration || 0 });
        }
      };
      video.onseeked = () => {
        clearTimeout(timer);
        const w = video.videoWidth || 640;
        const h = video.videoHeight || 360;
        const scale = Math.min(1, 520 / Math.max(w, h, 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => {
              finish({
                thumbnailBlob: blob ?? undefined,
                width: video.videoWidth,
                height: video.videoHeight,
                durationSec: Number.isFinite(video.duration) ? video.duration : 0,
              });
            },
            "image/jpeg",
            0.8
          );
        } else {
          finish({ width: w, height: h, durationSec: Number.isFinite(video.duration) ? video.duration : 0 });
        }
      };
      video.onerror = () => {
        clearTimeout(timer);
        finish({});
      };
      video.src = url;
    });
  }

  return {};
}
