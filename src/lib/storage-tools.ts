"use client";

/** أدوات التخزين: مستعرض لكل أنواع التخزين، نسخ احتياطي/استعادة، فحص الملفات المفقودة، تنظيف آمن. */

import type { MediaFileItem } from "@/lib/types";
import { DB_NAME, STORES, blobSizeBytes, countBlobChunks, idbClear, idbCount, idbDelete, idbGetAll, idbGetAllKeys, idbPutMany, type StoreName } from "@/lib/local-api/idb";
import { deleteOpfsRawPath, listOpfsRaw, readFileFromOpfs } from "@/lib/opfs-storage";
import { getHandleState, getUnavailableLinkedIds } from "@/lib/local-fs";

export interface StoreInfo { name: StoreName; label: string; count: number; bytes: number | null }

const LABELS: Record<string, string> = {
  kv: "إعدادات وحالة التشغيل", media: "سجلات الملفات", folders: "المجلدات", playlists: "قوائم التشغيل", bookmarks: "العلامات المرجعية",
  linkeddirs: "المجلدات المرتبطة", history: "سجل التشغيل", aimsgs: "محادثات المساعد", blobs: "بيانات الملفات (أجزاء)", covers: "الأغلفة والترجمات",
  handles: "صلاحيات الوصول (Handles)", diagnostics: "سجل التشخيص",
};

export async function inspectIndexedDb(): Promise<StoreInfo[]> {
  const out: StoreInfo[] = [];
  for (const name of Object.values(STORES)) {
    const count = await idbCount(name).catch(() => 0);
    let bytes: number | null = null;
    if (name === STORES.blobs) bytes = (await blobSizeBytes().catch(() => ({ bytes: 0 }))).bytes;
    else if (name === STORES.covers) {
      const rows = await idbGetAll<{ blob: Blob }>(name).catch(() => []);
      bytes = rows.reduce((s, r) => s + (r.blob?.size ?? 0), 0);
    } else if (name !== STORES.handles && count < 4000) {
      const rows = await idbGetAll<unknown>(name).catch(() => []);
      bytes = new Blob([JSON.stringify(rows)]).size;
    }
    out.push({ name, label: LABELS[name] ?? name, count, bytes });
  }
  return out;
}

export async function listStoreKeys(name: StoreName): Promise<string[]> {
  return (await idbGetAllKeys(name)).slice(0, 200);
}
export async function deleteStoreKey(name: StoreName, key: string) { await idbDelete(name, key); }
export async function clearStore(name: StoreName) { await idbClear(name); }

export async function listOtherDatabases(): Promise<string[]> {
  try {
    const dbs = await (indexedDB as unknown as { databases?: () => Promise<Array<{ name?: string }>> }).databases?.();
    return (dbs ?? []).map((d) => d.name ?? "").filter((n) => n && n !== DB_NAME);
  } catch { return []; }
}
export function deleteDatabase(name: string): Promise<void> {
  return new Promise((res, rej) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = () => res(); r.onerror = () => rej(r.error); r.onblocked = () => res(); });
}

export const listOpfs = listOpfsRaw;
export const deleteOpfsPath = deleteOpfsRawPath;

export function listLocalStorage(): Array<{ key: string; bytes: number }> {
  const out: Array<{ key: string; bytes: number }> = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    out.push({ key: k, bytes: (localStorage.getItem(k) ?? "").length * 2 });
  }
  return out;
}

export function listCookies(): Array<{ name: string; bytes: number }> {
  return document.cookie.split(";").map((c) => c.trim()).filter(Boolean).map((c) => ({ name: c.split("=")[0], bytes: c.length }));
}
export function deleteCookie(name: string) { document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`; }

export async function listCaches(): Promise<Array<{ name: string; entries: string[] }>> {
  if (typeof caches === "undefined") return [];
  const out: Array<{ name: string; entries: string[] }> = [];
  for (const n of await caches.keys()) {
    const c = await caches.open(n);
    out.push({ name: n, entries: (await c.keys()).map((r) => r.url) });
  }
  return out;
}
export async function deleteCache(name: string, url?: string) {
  if (url) await (await caches.open(name)).delete(url);
  else await caches.delete(name);
}
export async function listServiceWorkers(): Promise<string[]> {
  if (!("serviceWorker" in navigator)) return [];
  return (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope);
}
export async function unregisterServiceWorkers() {
  for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
}

export async function wipeEverything() {
  for (const n of Object.values(STORES)) await idbClear(n).catch(() => {});
  for (const f of await listOpfsRaw()) await deleteOpfsRawPath(f.path.split("/")[0]).catch(() => {});
  localStorage.clear();
  for (const c of listCookies()) deleteCookie(c.name);
  if (typeof caches !== "undefined") for (const n of await caches.keys()) await caches.delete(n);
}

/* ───── Missing files ───── */

export interface MissingFile { item: MediaFileItem; reason: "opfs" | "idb" | "permission" | "source" }

export async function scanMissing(media: MediaFileItem[]): Promise<MissingFile[]> {
  const out: MissingFile[] = [];
  const unavailable = getUnavailableLinkedIds();
  for (const m of media) {
    if (m.storageMode === "opfs") {
      if (!m.opfsPath || !(await readFileFromOpfs(m.opfsPath))) out.push({ item: m, reason: "opfs" });
    } else if (m.storageMode === "vault") {
      if ((await countBlobChunks(m.id)) === 0) out.push({ item: m, reason: "idb" });
    } else if (m.storageMode === "local-handle" && m.linkedDirId) {
      const st = getHandleState(m.linkedDirId);
      if (unavailable.has(m.linkedDirId) || st === "prompt") out.push({ item: m, reason: st === "prompt" ? "permission" : "source" });
    }
  }
  return out;
}

/* ───── Backup / Restore ───── */

const BACKUP_STORES: StoreName[] = [STORES.kv, STORES.media, STORES.folders, STORES.playlists, STORES.bookmarks, STORES.linkedDirs, STORES.history, STORES.aiMessages];

export async function exportBackup(): Promise<Blob> {
  const data: Record<string, unknown> = { app: "USE PLAYER", version: 2, createdAt: new Date().toISOString(), note: "نسخة بيانات (قاعدة المكتبة والإعدادات) — لا تتضمن محتوى الملفات نفسها." };
  for (const s of BACKUP_STORES) data[s] = await idbGetAll(s);
  const prefs: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith("use-player")) prefs[k] = localStorage.getItem(k) ?? ""; }
  data.localStorage = prefs;
  return new Blob([JSON.stringify(data)], { type: "application/json" });
}

export async function importBackup(file: File): Promise<{ restored: number }> {
  const data = JSON.parse(await file.text()) as Record<string, unknown>;
  if (data.app !== "USE PLAYER") throw new Error("TypeError: not a USE PLAYER backup");
  let restored = 0;
  for (const s of BACKUP_STORES) {
    const rows = data[s];
    if (Array.isArray(rows)) { await idbPutMany(s, rows); restored += rows.length; }
  }
  const ls = data.localStorage as Record<string, string> | undefined;
  if (ls) for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v);
  return { restored };
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function storageEstimate() {
  const est = (await navigator.storage?.estimate?.()) ?? {};
  const persisted = (await navigator.storage?.persisted?.()) ?? false;
  return { usage: est.usage ?? 0, quota: est.quota ?? 0, persisted };
}
