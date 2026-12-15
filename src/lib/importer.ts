"use client";

/**
 * USE PLAYER — محرك الاستيراد الحقيقي.
 * - وجهات حقيقية: IndexedDB (أجزاء 8MB) أو OPFS (كتابة متدفقة) أو ربط مباشر بدون نسخ.
 * - تقدم فعلي بالبايت (لا مؤقتات ولا أرقام وهمية)، سرعة، وقت متبقٍ، إيقاف مؤقت/استئناف/إلغاء/إعادة محاولة.
 * - معالجة متوازية مدروسة، دون قراءة الملف كاملاً في الذاكرة.
 */

import { create } from "zustand";
import { detectCategory, getExtension } from "@/lib/utils";
import { BLOB_CHUNK_BYTES, deleteBlobChunks, genId, putBlobChunk } from "@/lib/local-api/idb";
import { registerItems, type RegisterItem } from "@/lib/local-api/server";
import { deleteFileFromOpfs, isOpfsSupported, requestPersistentStorage, saveFileToOpfsStreaming } from "@/lib/opfs-storage";
import {
  extractClientThumbnail,
  pickLocalDirectory,
  pickLocalFiles,
  registerDirectoryHandle,
  scanDirectoryRecursive,
} from "@/lib/local-fs";
import { reportError } from "@/lib/diagnostics";

export type ImportDest = "idb" | "opfs" | "link-files" | "link-folder";
export type ImportItemStatus = "queued" | "active" | "done" | "failed" | "skipped";

export interface ImportItem {
  name: string;
  size: number;
  bytes: number;
  status: ImportItemStatus;
  category: string;
  error?: string;
  code?: string;
}

export interface ImportJob {
  active: boolean;
  open: boolean; // نافذة التقدم ظاهرة
  dest: ImportDest;
  status: "idle" | "scanning" | "running" | "paused" | "done" | "canceled" | "error";
  phase: string;
  totalFiles: number;
  doneFiles: number;
  failedFiles: number;
  totalBytes: number;
  doneBytes: number;
  speedBps: number;
  etaSec: number | null;
  currentName: string;
  startedAt: number;
  finishedAt: number | null;
  items: ImportItem[];
  byCategory: Record<string, number>;
  message: string;
}

const EMPTY: ImportJob = {
  active: false, open: false, dest: "idb", status: "idle", phase: "", totalFiles: 0, doneFiles: 0, failedFiles: 0,
  totalBytes: 0, doneBytes: 0, speedBps: 0, etaSec: null, currentName: "", startedAt: 0, finishedAt: null,
  items: [], byCategory: {}, message: "",
};

export const useImportJob = create<ImportJob>(() => ({ ...EMPTY }));

/* ───────── internal runtime ───────── */

interface Runtime {
  files: File[];
  folderId: string | null;
  dest: ImportDest;
  abort: AbortController;
  paused: boolean;
  resumeWaiters: Array<() => void>;
  linkMeta?: { dirId: string; dirName: string; relPaths: string[]; singleIds?: string[] };
  afterDone?: () => Promise<void> | void;
}

let rt: Runtime | null = null;
let lastTick = 0;
let lastBytes = 0;
let speedEma = 0;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flush(partial?: Partial<ImportJob>) {
  const s = useImportJob.getState();
  const elapsed = (Date.now() - s.startedAt) / 1000;
  const now = performance.now();
  if (now - lastTick > 400) {
    const inst = ((s.doneBytes - lastBytes) / (now - lastTick)) * 1000;
    speedEma = speedEma === 0 ? inst : speedEma * 0.7 + inst * 0.3;
    lastTick = now;
    lastBytes = s.doneBytes;
  }
  const remaining = Math.max(0, s.totalBytes - s.doneBytes);
  const eta = speedEma > 1024 && remaining > 0 ? remaining / speedEma : null;
  void elapsed;
  useImportJob.setState({ ...partial, speedBps: speedEma, etaSec: eta, items: [...s.items] });
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flush();
  }, 180);
}

async function waitIfPaused() {
  while (rt?.paused) await new Promise<void>((res) => rt?.resumeWaiters.push(res));
}

function touch(i: number, patch: Partial<ImportItem>) {
  const s = useImportJob.getState();
  s.items[i] = { ...s.items[i], ...patch };
}

function addBytes(delta: number, i: number) {
  const s = useImportJob.getState();
  s.items[i] = { ...s.items[i], bytes: s.items[i].bytes + delta };
  useImportJob.setState({ doneBytes: s.doneBytes + delta });
  scheduleFlush();
}

/* ───────── helpers ───────── */

async function quickFingerprint(file: File): Promise<string | null> {
  try {
    if (!crypto?.subtle) return null;
    const head = await file.slice(0, 262144).arrayBuffer();
    const tail = file.size > 524288 ? await file.slice(file.size - 262144).arrayBuffer() : new ArrayBuffer(0);
    const joined = new Uint8Array(head.byteLength + tail.byteLength + 8);
    joined.set(new Uint8Array(head), 0);
    joined.set(new Uint8Array(tail), head.byteLength);
    new DataView(joined.buffer).setFloat64(head.byteLength + tail.byteLength, file.size);
    const digest = await crypto.subtle.digest("SHA-256", joined);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
  } catch {
    return null;
  }
}

interface Meta {
  title?: string; artist?: string; album?: string; albumArtist?: string; genre?: string;
  year?: number | null; trackNumber?: number | null; durationSec?: number; bitrate?: number | null;
  sampleRate?: number | null; lyrics?: string; coverBlob?: Blob | null; width?: number | null; height?: number | null;
}

// عملية فك الترميز الثقيلة (الصور/الفيديو) تُنفذ واحدة تلو الأخرى لمنع انهيار المتصفح.
let thumbChain: Promise<unknown> = Promise.resolve();
function serialThumb<T>(fn: () => Promise<T>): Promise<T> {
  const run = thumbChain.then(fn, fn);
  thumbChain = run.catch(() => {});
  return run;
}

async function extractMeta(file: File, category: string): Promise<Meta> {
  try {
    if (category === "audio") {
      const { parseBlob } = await import("music-metadata");
      const m = await parseBlob(file, { skipPostHeaders: true, duration: true });
      const pic = m.common.picture?.[0];
      const lyricsRaw = m.common.lyrics?.[0];
      const lyrics = typeof lyricsRaw === "string" ? lyricsRaw : (lyricsRaw as { text?: string } | undefined)?.text ?? "";
      return {
        title: m.common.title?.trim(),
        artist: m.common.artist?.trim(),
        album: m.common.album?.trim(),
        albumArtist: m.common.albumArtist?.trim(),
        genre: m.common.genres?.join(", "),
        year: m.common.year ?? null,
        trackNumber: m.common.trackNumber ?? null,
        durationSec: m.format.duration ?? 0,
        bitrate: m.format.bitrate ? Math.round(m.format.bitrate / 1000) : null,
        sampleRate: m.format.sampleRate ?? null,
        lyrics: lyrics || "",
        coverBlob: pic ? new Blob([new Uint8Array(pic.data)], { type: pic.format || "image/jpeg" }) : null,
      };
    }
    if (category === "image" || category === "video") {
      if (category === "video" && file.size > 4 * 1024 * 1024 * 1024) return {};
      const t = await serialThumb(() => extractClientThumbnail(file, category));
      return { coverBlob: t.thumbnailBlob ?? null, width: t.width ?? null, height: t.height ?? null, durationSec: t.durationSec ?? 0 };
    }
  } catch (e) {
    console.warn("metadata extraction skipped:", file.name, e);
  }
  return {};
}

async function copyToIdb(id: string, file: File, idx: number, signal: AbortSignal) {
  let n = 0;
  try {
    for (let off = 0; off < file.size || (file.size === 0 && n === 0); off += BLOB_CHUNK_BYTES) {
      await waitIfPaused();
      if (signal.aborted) throw new DOMException("Import canceled", "AbortError");
      const part = file.slice(off, Math.min(file.size, off + BLOB_CHUNK_BYTES));
      await putBlobChunk(id, n++, part);
      addBytes(part.size, idx);
      if (file.size === 0) break;
    }
  } catch (e) {
    await deleteBlobChunks(id).catch(() => {});
    throw e;
  }
}

/* ───────── public API ───────── */

export function dismissImportWindow() {
  useImportJob.setState({ open: false });
  if (!useImportJob.getState().active) useImportJob.setState({ ...EMPTY });
}

export function pauseImport() {
  if (!rt) return;
  rt.paused = true;
  useImportJob.setState({ status: "paused" });
}

export function resumeImport() {
  if (!rt) return;
  rt.paused = false;
  rt.resumeWaiters.splice(0).forEach((r) => r());
  useImportJob.setState({ status: "running" });
}

export function cancelImport() {
  if (!rt) return;
  rt.abort.abort();
  rt.paused = false;
  rt.resumeWaiters.splice(0).forEach((r) => r());
}

async function runWorkers(indices: number[], worker: (i: number) => Promise<void>, concurrency: number) {
  let cursor = 0;
  const lanes = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (cursor < indices.length) {
      if (rt?.abort.signal.aborted) return;
      const i = indices[cursor++];
      await worker(i);
    }
  });
  await Promise.all(lanes);
}

function initJob(files: File[], dest: ImportDest, phase: string) {
  speedEma = 0;
  lastTick = performance.now();
  lastBytes = 0;
  useImportJob.setState({
    ...EMPTY,
    active: true,
    open: true,
    dest,
    status: "running",
    phase,
    totalFiles: files.length,
    totalBytes: files.reduce((s, f) => s + f.size, 0),
    startedAt: Date.now(),
    items: files.map((f) => ({
      name: f.name, size: f.size, bytes: 0, status: "queued" as ImportItemStatus, category: detectCategory(f.name, f.type),
    })),
  });
}

function finalize(summaryMessage: string) {
  const s = useImportJob.getState();
  const aborted = rt?.abort.signal.aborted;
  const byCategory: Record<string, number> = {};
  for (const it of s.items) if (it.status === "done") byCategory[it.category] = (byCategory[it.category] || 0) + 1;
  speedEma = 0;
  useImportJob.setState({
    active: false,
    status: aborted ? "canceled" : s.failedFiles > 0 && s.doneFiles === 0 ? "error" : "done",
    finishedAt: Date.now(),
    phase: aborted ? "أُلغي الاستيراد" : "اكتمل",
    currentName: "",
    etaSec: 0,
    byCategory,
    message: summaryMessage,
    items: [...s.items],
  });
}

/** نسخ الملفات داخل تخزين التطبيق (IndexedDB أو OPFS). */
export async function startCopyImport(
  files: File[],
  dest: "idb" | "opfs",
  folderId: string | null,
  afterDone?: () => Promise<void> | void
) {
  if (useImportJob.getState().active) return;
  const list = files.filter((f) => f.size >= 0);
  if (list.length === 0) return;
  initJob(list, dest, dest === "opfs" ? "نسخ إلى OPFS" : "نسخ إلى IndexedDB");
  rt = { files: list, folderId, dest, abort: new AbortController(), paused: false, resumeWaiters: [], afterDone };
  await runCopy(list.map((_, i) => i));
}

async function runCopy(indices: number[]) {
  const r = rt!;
  const dest = r.dest as "idb" | "opfs";
  try {
    if (dest === "opfs") {
      if (!isOpfsSupported()) throw new Error("OPFS غير مدعوم في هذا المتصفح");
      await requestPersistentStorage();
    } else {
      await requestPersistentStorage();
    }
  } catch (e) {
    const rec = await reportError("storage", "init-destination", e, { dest });
    useImportJob.setState({ status: "error", active: false, message: `${rec.reasonText} — رقم الخطأ ${rec.code}` });
    return;
  }

  const total = r.files.length;
  const big = r.files.some((f) => f.size > 256 * 1024 * 1024);
  const concurrency = big ? 2 : total > 6 ? 4 : 3;

  await runWorkers(
    indices,
    async (i) => {
      const file = r.files[i];
      const category = detectCategory(file.name, file.type);
      touch(i, { status: "active", bytes: 0, error: undefined });
      useImportJob.setState({ currentName: file.name });
      // إعادة المحاولة: لا نحسب البايتات مرتين
      const prev = useImportJob.getState();
      void prev;
      const id = genId("med");
      let opfsPath: string | null = null;
      try {
        if (dest === "opfs") {
          opfsPath = await saveFileToOpfsStreaming(`${id}_${file.name}`, file, (d) => addBytes(d, i), {
            signal: r.abort.signal,
            waitIfPaused,
          });
        } else {
          await copyToIdb(id, file, i, r.abort.signal);
        }
        const [meta, checksum] = await Promise.all([extractMeta(file, category), quickFingerprint(file)]);
        const item: RegisterItem = {
          id,
          originalName: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
          storageMode: dest === "opfs" ? "opfs" : "vault",
          opfsPath,
          folderId: r.folderId,
          checksum,
          ...meta,
        };
        await registerItems([item]);
        touch(i, { status: "done" });
        const s = useImportJob.getState();
        useImportJob.setState({ doneFiles: s.doneFiles + 1 });
      } catch (e) {
        if (opfsPath) await deleteFileFromOpfs(opfsPath).catch(() => {});
        const canceled = (e as DOMException)?.name === "AbortError";
        if (canceled) {
          touch(i, { status: "skipped", error: "أُلغي" });
        } else {
          const rec = await reportError("import", dest === "opfs" ? "copy-opfs" : "copy-idb", e, {
            file: file.name, size: file.size, type: file.type, dest,
          });
          touch(i, { status: "failed", error: rec.reasonText, code: rec.code });
          const s = useImportJob.getState();
          useImportJob.setState({ failedFiles: s.failedFiles + 1 });
        }
      }
      scheduleFlush();
    },
    concurrency
  );
  flush();
  const s = useImportJob.getState();
  finalize(`تم استيراد ${s.doneFiles} من ${s.totalFiles}${s.failedFiles ? ` — فشل ${s.failedFiles}` : ""}`);
  await r.afterDone?.();
}

/** إعادة محاولة الملفات الفاشلة فقط. */
export async function retryFailedImports() {
  if (!rt || useImportJob.getState().active) return;
  const s = useImportJob.getState();
  const failed = s.items.map((it, i) => (it.status === "failed" || it.status === "skipped" ? i : -1)).filter((i) => i >= 0);
  if (failed.length === 0) return;
  rt.abort = new AbortController();
  speedEma = 0;
  lastTick = performance.now();
  useImportJob.setState({
    active: true, open: true, status: "running", failedFiles: 0, phase: "إعادة المحاولة",
    totalBytes: s.doneBytes + failed.reduce((a, i) => a + s.items[i].size, 0), finishedAt: null,
  });
  if (rt.dest === "link-files" || rt.dest === "link-folder") await runLink(failed);
  else await runCopy(failed);
}

/* ───────── ربط مباشر بدون نسخ ───────── */

async function runLink(indices: number[]) {
  const r = rt!;
  const meta = r.linkMeta!;
  const items: RegisterItem[] = [];
  await runWorkers(
    indices,
    async (i) => {
      const file = r.files[i];
      const category = detectCategory(file.name, file.type);
      touch(i, { status: "active" });
      useImportJob.setState({ currentName: file.name });
      try {
        await waitIfPaused();
        const [m, checksum] = await Promise.all([extractMeta(file, category), quickFingerprint(file)]);
        items.push({
          originalName: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
          storageMode: "local-handle",
          localRelativePath: meta.relPaths[i],
          linkedDirId: meta.singleIds ? meta.singleIds[i] : meta.dirId,
          folderId: r.folderId,
          checksum,
          ...m,
        });
        addBytes(file.size, i);
        touch(i, { status: "done" });
        const s = useImportJob.getState();
        useImportJob.setState({ doneFiles: s.doneFiles + 1 });
      } catch (e) {
        const rec = await reportError("fs", "link-file", e, { file: file.name, size: file.size });
        touch(i, { status: "failed", error: rec.reasonText, code: rec.code });
        const s = useImportJob.getState();
        useImportJob.setState({ failedFiles: s.failedFiles + 1 });
      }
      scheduleFlush();
    },
    4
  );
  try {
    // تسجيل على دفعات
    for (let off = 0; off < items.length; off += 200) {
      const batch = items.slice(off, off + 200);
      await registerItems(batch, off === 0 && !meta.singleIds ? { id: meta.dirId, name: meta.dirName, permissionMode: "readwrite" } : undefined);
    }
  } catch (e) {
    const rec = await reportError("storage", "register-linked", e, { count: items.length });
    useImportJob.setState({ message: `${rec.reasonText} — ${rec.code}` });
  }
  flush();
  const s = useImportJob.getState();
  finalize(`تم ربط ${s.doneFiles} ملف مباشرة بدون نسخ${s.failedFiles ? ` — فشل ${s.failedFiles}` : ""}`);
  await r.afterDone?.();
}

/** ربط ملفات مفردة مباشرة (File Handles محفوظة في IndexedDB). */
export async function startLinkFiles(folderId: string | null, afterDone?: () => Promise<void> | void): Promise<boolean> {
  if (useImportJob.getState().active) return false;
  const picked = await pickLocalFiles();
  if (picked.length === 0) return false;
  const files = picked.map((p) => p.file);
  initJob(files, "link-files", "ربط الملفات مباشرة");
  rt = {
    files, folderId, dest: "link-files", abort: new AbortController(), paused: false, resumeWaiters: [], afterDone,
    linkMeta: { dirId: "", dirName: "", relPaths: files.map((f) => f.name), singleIds: picked.map((p) => p.id) },
  };
  await runLink(files.map((_, i) => i));
  return true;
}

/** ربط مجلد كامل مباشرة (Directory Handle محفوظ في IndexedDB). */
export async function startLinkFolder(afterDone?: () => Promise<void> | void): Promise<boolean> {
  if (useImportJob.getState().active) return false;
  const handle = await pickLocalDirectory("readwrite");
  if (!handle) return false;
  const dirId = `ld_${handle.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10)}_${Date.now().toString(36)}`;
  await registerDirectoryHandle(dirId, handle);
  speedEma = 0;
  useImportJob.setState({
    ...EMPTY, active: true, open: true, dest: "link-folder", status: "scanning", phase: `فحص «${handle.name}»`, startedAt: Date.now(),
  });
  const scanned = await scanDirectoryRecursive(handle, dirId, "", 5000, [], (count, name) => {
    useImportJob.setState({ totalFiles: count, currentName: name });
  });
  if (scanned.length === 0) {
    useImportJob.setState({ active: false, status: "done", message: "المجلد فارغ أو لا يحتوي ملفات قابلة للقراءة", finishedAt: Date.now() });
    return false;
  }
  const files = scanned.map((s) => s.file);
  initJob(files, "link-folder", `ربط «${handle.name}» مباشرة`);
  rt = {
    files, folderId: null, dest: "link-folder", abort: new AbortController(), paused: false, resumeWaiters: [], afterDone,
    linkMeta: { dirId, dirName: handle.name, relPaths: scanned.map((s) => s.relativePath) },
  };
  await runLink(files.map((_, i) => i));
  return true;
}

export { getExtension };
