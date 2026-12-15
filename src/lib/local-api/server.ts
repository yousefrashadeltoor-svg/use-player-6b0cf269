"use client";

/**
 * USE PLAYER — Local API.
 * بديل كامل للخادم: يعالج مسارات /api/* داخل المتصفح فوق IndexedDB، فتعمل كل واجهات التطبيق
 * بدون أي اتصال أو خادم (وتعمل داخل ملف HTML واحد).
 */

import type {
  BookmarkRecord,
  FolderItem,
  LinkedDirectoryRecord,
  MediaFileItem,
  PlaybackStateRecord,
  PlaylistItemRecord,
} from "@/lib/types";
import { detectCategory, getExtension, sanitizeFileName, srtToVtt, stripExtension } from "@/lib/utils";
import { resolveSmartPlaylistIds } from "@/lib/media-serializers";
import { deleteFileFromOpfs } from "@/lib/opfs-storage";
import {
  STORES,
  blobSizeBytes,
  deleteBlobChunks,
  genId,
  getBlobChunks,
  idbDelete,
  idbDeleteMany,
  idbGet,
  idbGetAll,
  idbPut,
  idbPutMany,
  kvGet,
  kvSet,
} from "./idb";

interface PlaylistRow {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  isSmart: boolean;
  smartRule: string | null;
  sortOrder: number;
  manualIds: string[];
  createdAt: string;
  updatedAt: string;
}

interface FolderRow {
  id: string;
  name: string;
  parentId: string | null;
  description: string;
  color: string;
  icon: string;
  categoryHint: string;
  isSystem: boolean;
  isPinned: boolean;
  sourceType: string;
  localDirName: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface CoverRow {
  key: string;
  blob: Blob;
  createdAt: string;
}

const DEFAULT_FOLDERS: Array<Partial<FolderRow> & { id: string; name: string }> = [
  { id: "fld_music", name: "الموسيقى", description: "مكتبة المقاطع الصوتية والأغاني", color: "#38bdf8", icon: "music", categoryHint: "audio", sortOrder: 1 },
  { id: "fld_videos", name: "الفيديوهات", description: "مكتبة الأفلام والمقاطع المرئية", color: "#a855f7", icon: "video", categoryHint: "video", sortOrder: 2 },
  { id: "fld_images", name: "الصور", description: "معرض الصور والأغلفة واللقطات", color: "#10b981", icon: "image", categoryHint: "image", sortOrder: 3 },
  { id: "fld_documents", name: "المستندات", description: "ملفات PDF و Word و Excel والنصوص والأكواد", color: "#f59e0b", icon: "file-text", categoryHint: "document", sortOrder: 4 },
];

const DEFAULT_SMART: Array<{ id: string; name: string; description: string; smartRule: string; sortOrder: number }> = [
  { id: "pl_favorites", name: "المفضلة", description: "جميع الملفات والمقاطع المفضلة لديك", smartRule: "favorites", sortOrder: 1 },
  { id: "pl_most_played", name: "الأكثر تشغيلاً", description: "المقاطع الأكثر استماعاً ومشاهدة", smartRule: "most_played", sortOrder: 2 },
  { id: "pl_recent_added", name: "المضافة مؤخراً", description: "أحدث الملفات المستوردة أو المربوطة", smartRule: "recent_added", sortOrder: 3 },
  { id: "pl_recent_played", name: "المشغّلة مؤخراً", description: "سجل آخر ما تم تشغيله", smartRule: "recent_played", sortOrder: 4 },
];

export function defaultFolderForCategory(category: string): string {
  switch (category) {
    case "audio":
      return "fld_music";
    case "video":
      return "fld_videos";
    case "image":
      return "fld_images";
    default:
      return "fld_documents";
  }
}

let seeded = false;
async function ensureDefaults() {
  if (seeded) return;
  const [folders, playlists] = await Promise.all([
    idbGetAll<FolderRow>(STORES.folders),
    idbGetAll<PlaylistRow>(STORES.playlists),
  ]);
  const now = new Date().toISOString();
  const fIds = new Set(folders.map((f) => f.id));
  const pIds = new Set(playlists.map((p) => p.id));
  const newFolders = DEFAULT_FOLDERS.filter((f) => !fIds.has(f.id)).map(
    (f): FolderRow => ({
      id: f.id,
      name: f.name,
      parentId: null,
      description: f.description ?? "",
      color: f.color ?? "#38bdf8",
      icon: f.icon ?? "folder",
      categoryHint: f.categoryHint ?? "all",
      isSystem: true,
      isPinned: true,
      sourceType: "vault",
      localDirName: null,
      sortOrder: f.sortOrder ?? 0,
      createdAt: now,
      updatedAt: now,
    })
  );
  const newPl = DEFAULT_SMART.filter((p) => !pIds.has(p.id)).map(
    (p): PlaylistRow => ({
      id: p.id,
      name: p.name,
      description: p.description,
      coverUrl: null,
      isSmart: true,
      smartRule: p.smartRule,
      sortOrder: p.sortOrder,
      manualIds: [],
      createdAt: now,
      updatedAt: now,
    })
  );
  await idbPutMany(STORES.folders, newFolders);
  await idbPutMany(STORES.playlists, newPl);
  seeded = true;
}

/* ────────────── Cover / asset blobs ────────────── */

const coverUrlCache = new Map<string, string>();

export function coverKeyFromRef(ref: string | null | undefined): string | null {
  return ref && ref.startsWith("cover:") ? ref.slice(6) : null;
}

async function resolveCoverRef(ref: string | null): Promise<string | null> {
  if (!ref) return null;
  const key = coverKeyFromRef(ref);
  if (!key) return ref;
  const cached = coverUrlCache.get(key);
  if (cached) return cached;
  const row = await idbGet<CoverRow>(STORES.covers, key);
  if (!row) return null;
  const url = URL.createObjectURL(row.blob);
  coverUrlCache.set(key, url);
  return url;
}

export async function downscaleImage(blob: Blob, maxDim = 1000): Promise<Blob> {
  try {
    if (!blob.type.startsWith("image/") || blob.type === "image/gif" || blob.type === "image/svg+xml") return blob;
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    if (scale >= 1 && blob.size < 600_000) {
      bmp.close();
      return blob;
    }
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bmp.close();
      return blob;
    }
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.88));
    return out && out.size < blob.size ? out : blob;
  } catch {
    return blob;
  }
}

export async function storeAssetBlob(blob: Blob, prefix = "cv"): Promise<string> {
  const key = genId(prefix);
  await idbPut<CoverRow>(STORES.covers, { key, blob, createdAt: new Date().toISOString() });
  return `cover:${key}`;
}

async function ingestUrlAsCover(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith("cover:")) return url;
  if (url.startsWith("blob:") || url.startsWith("data:")) {
    try {
      const blob = await (await fetch(url)).blob();
      return storeAssetBlob(await downscaleImage(blob));
    } catch {
      return null;
    }
  }
  return url;
}

async function releaseCoverRef(ref: string | null | undefined, keepIfUsedBy?: string) {
  const key = coverKeyFromRef(ref);
  if (!key) return;
  // لا نحذف الغلاف إذا كان مستخدماً من ملف آخر
  const all = await idbGetAll<MediaFileItem>(STORES.media);
  if (all.some((m) => m.id !== keepIfUsedBy && (m.coverUrl === ref || m.subtitleUrl === ref))) return;
  const cached = coverUrlCache.get(key);
  if (cached) {
    URL.revokeObjectURL(cached);
    coverUrlCache.delete(key);
  }
  await idbDelete(STORES.covers, key);
}

/* ────────────── Media helpers ────────────── */

export interface RegisterItem {
  id?: string;
  title?: string;
  originalName: string;
  mimeType?: string;
  sizeBytes?: number;
  storageMode: "vault" | "opfs" | "local-handle" | "stream";
  opfsPath?: string | null;
  localRelativePath?: string | null;
  streamUrl?: string | null;
  linkedDirId?: string | null;
  folderId?: string | null;
  durationSec?: number;
  width?: number | null;
  height?: number | null;
  artist?: string;
  album?: string;
  albumArtist?: string;
  genre?: string;
  year?: number | null;
  trackNumber?: number | null;
  bitrate?: number | null;
  sampleRate?: number | null;
  lyrics?: string;
  coverUrl?: string | null;
  coverBlob?: Blob | null;
  checksum?: string | null;
  dominantColor?: string;
  exif?: Record<string, unknown>;
}

export async function registerItems(
  items: RegisterItem[],
  linkedDirectory?: { id: string; name: string; permissionMode?: "read" | "readwrite" }
): Promise<MediaFileItem[]> {
  await ensureDefaults();
  const now = new Date().toISOString();
  let linkedFolderId: string | null = null;
  if (linkedDirectory) {
    linkedFolderId = `fld_${linkedDirectory.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 16)}`;
    const exists = await idbGet<FolderRow>(STORES.folders, linkedFolderId);
    if (!exists) {
      await idbPut<FolderRow>(STORES.folders, {
        id: linkedFolderId,
        name: sanitizeFileName(linkedDirectory.name),
        parentId: null,
        description: "مجلد مرتبط مباشرة من الجهاز (قراءة في مكانه بدون نسخ)",
        color: "#10b981",
        icon: "hard-drive",
        categoryHint: "all",
        isSystem: false,
        isPinned: false,
        sourceType: "local-handle",
        localDirName: linkedDirectory.name,
        sortOrder: 40,
        createdAt: now,
        updatedAt: now,
      });
    }
    await idbPut<LinkedDirectoryRecord>(STORES.linkedDirs, {
      id: linkedDirectory.id,
      name: sanitizeFileName(linkedDirectory.name),
      folderId: linkedFolderId,
      permissionMode: linkedDirectory.permissionMode ?? "readwrite",
      fileCount: items.length,
      lastScannedAt: now,
      autoSync: false,
      createdAt: now,
    });
  }

  const created: MediaFileItem[] = [];
  for (const item of items) {
    const originalName = sanitizeFileName(item.originalName);
    const ext = getExtension(originalName);
    const mimeType = item.mimeType || (item.storageMode === "stream" ? "application/x-mpegURL" : "application/octet-stream");
    const category = item.storageMode === "stream" && ext === "m3u8" ? "video" : detectCategory(originalName, mimeType);
    const id = item.id || genId("med");
    const coverUrl = item.coverBlob
      ? await storeAssetBlob(await downscaleImage(item.coverBlob))
      : item.coverUrl
        ? await ingestUrlAsCover(item.coverUrl)
        : null;
    created.push({
      id,
      title: item.title?.trim() || stripExtension(originalName),
      originalName,
      mimeType,
      extension: ext,
      category,
      sizeBytes: Math.round(item.sizeBytes || 0),
      storageMode: item.storageMode,
      vaultFileName: item.storageMode === "vault" ? id : null,
      opfsPath: item.opfsPath ?? null,
      localRelativePath: item.localRelativePath ?? null,
      streamUrl: item.streamUrl ?? null,
      linkedDirId: item.linkedDirId ?? linkedDirectory?.id ?? null,
      coverUrl,
      subtitleUrl: null,
      durationSec: item.durationSec ?? 0,
      width: item.width ?? null,
      height: item.height ?? null,
      artist: item.artist ?? "",
      album: item.album ?? "",
      albumArtist: item.albumArtist ?? "",
      genre: item.genre ?? "",
      year: item.year ?? null,
      trackNumber: item.trackNumber ?? null,
      bitrate: item.bitrate ?? null,
      sampleRate: item.sampleRate ?? null,
      lyrics: item.lyrics ?? "",
      tags: [],
      exif: item.exif ?? {},
      dominantColor: item.dominantColor ?? "#38bdf8",
      isFavorite: false,
      isTrashed: false,
      trashedAt: null,
      playCount: 0,
      lastPlayedAt: null,
      lastPositionSec: 0,
      folderId: item.folderId || linkedFolderId || defaultFolderForCategory(category),
      checksum: item.checksum ?? null,
      createdAt: now,
      updatedAt: now,
    });
  }
  await idbPutMany(STORES.media, created);
  return Promise.all(created.map(withResolvedAssets));
}

async function withResolvedAssets(m: MediaFileItem): Promise<MediaFileItem> {
  const [coverUrl, subtitleUrl] = await Promise.all([resolveCoverRef(m.coverUrl), resolveCoverRef(m.subtitleUrl)]);
  return { ...m, coverUrl, subtitleUrl };
}

export async function getVaultBlob(id: string, type?: string): Promise<Blob | null> {
  const chunks = await getBlobChunks(id);
  if (chunks.length === 0) return null;
  const item = await idbGet<MediaFileItem>(STORES.media, id);
  return new Blob(chunks, { type: type || item?.mimeType || "application/octet-stream" });
}

export async function replaceVaultBlob(id: string, blob: Blob) {
  await deleteBlobChunks(id);
  const { putBlobChunk, BLOB_CHUNK_BYTES } = await import("./idb");
  let n = 0;
  for (let off = 0; off < blob.size; off += BLOB_CHUNK_BYTES) {
    await putBlobChunk(id, n++, blob.slice(off, off + BLOB_CHUNK_BYTES));
  }
}

/** حذف نهائي شامل: الملف + الأجزاء + الغلاف + قوائم التشغيل + العلامات + السجل. */
export async function purgeMediaRecords(ids: string[]) {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  const [media, playlists, bookmarks, history] = await Promise.all([
    idbGetAll<MediaFileItem>(STORES.media),
    idbGetAll<PlaylistRow>(STORES.playlists),
    idbGetAll<BookmarkRecord>(STORES.bookmarks),
    idbGetAll<{ id: string; mediaFileId: string }>(STORES.history),
  ]);
  const doomed = media.filter((m) => idSet.has(m.id));
  for (const m of doomed) {
    if (m.storageMode === "vault") await deleteBlobChunks(m.id);
    if (m.storageMode === "opfs" && m.opfsPath) await deleteFileFromOpfs(m.opfsPath).catch(() => false);
  }
  await idbDeleteMany(STORES.media, ids);
  for (const m of doomed) {
    await releaseCoverRef(m.coverUrl, m.id);
    await releaseCoverRef(m.subtitleUrl, m.id);
  }
  const touched = playlists.filter((p) => p.manualIds.some((x) => idSet.has(x)));
  await idbPutMany(
    STORES.playlists,
    touched.map((p) => ({ ...p, manualIds: p.manualIds.filter((x) => !idSet.has(x)) }))
  );
  await idbDeleteMany(STORES.bookmarks, bookmarks.filter((b) => idSet.has(b.mediaFileId)).map((b) => b.id));
  await idbDeleteMany(STORES.history, history.filter((h) => idSet.has(h.mediaFileId)).map((h) => h.id));
}

/* ────────────── Library ────────────── */

async function buildLibrary() {
  await ensureDefaults();
  const [mediaRows, folderRows, plRows, bookmarks, linked, history, state] = await Promise.all([
    idbGetAll<MediaFileItem>(STORES.media),
    idbGetAll<FolderRow>(STORES.folders),
    idbGetAll<PlaylistRow>(STORES.playlists),
    idbGetAll<BookmarkRecord>(STORES.bookmarks),
    idbGetAll<LinkedDirectoryRecord>(STORES.linkedDirs),
    idbGetAll<{ id: string; mediaFileId: string; playedAt: string; listenedSec: number; completed: boolean }>(STORES.history),
    kvGet<Partial<PlaybackStateRecord> | null>("playback_state", null),
  ]);

  const media = await Promise.all(
    mediaRows
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(async (m) => {
        const r = await withResolvedAssets(m);
        return r;
      })
  );

  const folders: FolderItem[] = folderRows
    .sort((a, b) => a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt))
    .map((f) => {
      const inside = media.filter((m) => !m.isTrashed && m.folderId === f.id);
      return {
        ...f,
        fileCount: inside.length,
        previewImages: inside.map((m) => m.coverUrl).filter((u): u is string => Boolean(u)).slice(0, 5),
      };
    });

  const byId = new Map(media.filter((m) => !m.isTrashed).map((m) => [m.id, m]));
  const playlists: PlaylistItemRecord[] = plRows
    .sort((a, b) => a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt))
    .map((p) => {
      const itemIds = p.isSmart ? resolveSmartPlaylistIds(p.smartRule, media) : p.manualIds.filter((id) => byId.has(id));
      const previewImages: string[] = [];
      const coverResolved = p.coverUrl && !p.coverUrl.startsWith("cover:") ? p.coverUrl : null;
      if (coverResolved) previewImages.push(coverResolved);
      for (const id of itemIds) {
        if (previewImages.length >= 5) break;
        const c = byId.get(id)?.coverUrl;
        if (c && !previewImages.includes(c)) previewImages.push(c);
      }
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        coverUrl: coverResolved,
        isSmart: p.isSmart,
        smartRule: p.smartRule,
        sortOrder: p.sortOrder,
        itemIds,
        itemCount: itemIds.length,
        previewImages,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      };
    });

  const blobStats = await blobSizeBytes().catch(() => ({ bytes: 0, chunks: 0 }));
  const own = mediaRows.filter((m) => m.storageMode === "vault" || m.storageMode === "opfs");
  return {
    media,
    folders,
    playlists,
    bookmarks: bookmarks.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    linkedDirectories: linked.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    playbackState: state,
    history: history.sort((a, b) => b.playedAt.localeCompare(a.playedAt)).slice(0, 60),
    vaultUsage: {
      totalBytes: Math.max(blobStats.bytes, own.reduce((s, m) => s + m.sizeBytes, 0)),
      fileCount: own.length,
      coverBytes: 0,
    },
  };
}

/* ────────────── Router ────────────── */

type Body = FormData | string | Blob | ArrayBuffer | null | undefined;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

async function readJson(body: Body): Promise<Record<string, unknown>> {
  if (typeof body === "string") {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}
function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

export async function handleApi(method: string, path: string, search: URLSearchParams, body: Body): Promise<Response> {
  const seg = path.replace(/^\/api\//, "").split("/").filter(Boolean).map(decodeURIComponent);
  const root = seg[0];
  try {
    await ensureDefaults();

    if (root === "health") return json({ ok: true, mode: "local" });

    if (root === "library") {
      if (method === "GET") return json(await buildLibrary());
      const b = await readJson(body);
      const action = b.action;
      if (action === "organize_by_type") {
        const rows = (await idbGetAll<MediaFileItem>(STORES.media)).filter((m) => !m.isTrashed);
        const changed = rows.filter((r) => r.folderId !== defaultFolderForCategory(r.category));
        await idbPutMany(STORES.media, changed.map((r) => ({ ...r, folderId: defaultFolderForCategory(r.category), updatedAt: new Date().toISOString() })));
        return json({ ok: true, moved: changed.length });
      }
      if (action === "organize_by_artist") {
        const rows = (await idbGetAll<MediaFileItem>(STORES.media)).filter((m) => !m.isTrashed && m.category === "audio" && m.artist.trim());
        const folders = await idbGetAll<FolderRow>(STORES.folders);
        const byName = new Map(folders.map((f) => [f.name.toLowerCase(), f.id]));
        let moved = 0;
        let created = 0;
        const now = new Date().toISOString();
        for (const r of rows) {
          const name = r.artist.trim();
          let fid = byName.get(name.toLowerCase());
          if (!fid) {
            fid = genId("fld");
            await idbPut<FolderRow>(STORES.folders, {
              id: fid, name, parentId: "fld_music", description: "", color: "#38bdf8", icon: "folder", categoryHint: "audio",
              isSystem: false, isPinned: false, sourceType: "vault", localDirName: null, sortOrder: 50, createdAt: now, updatedAt: now,
            });
            byName.set(name.toLowerCase(), fid);
            created++;
          }
          if (r.folderId !== fid) {
            await idbPut(STORES.media, { ...r, folderId: fid, updatedAt: now });
            moved++;
          }
        }
        return json({ ok: true, moved, created });
      }
      if (action === "empty_trash") {
        const trashed = (await idbGetAll<MediaFileItem>(STORES.media)).filter((m) => m.isTrashed);
        await purgeMediaRecords(trashed.map((m) => m.id));
        return json({ ok: true, deleted: trashed.length });
      }
      if (action === "find_duplicates") {
        const rows = (await idbGetAll<MediaFileItem>(STORES.media)).filter((m) => !m.isTrashed);
        const map = new Map<string, string[]>();
        for (const r of rows) {
          const key = r.checksum || `${r.originalName.toLowerCase()}::${r.sizeBytes}`;
          map.set(key, [...(map.get(key) || []), r.id]);
        }
        return json({ ok: true, groups: Array.from(map.values()).filter((g) => g.length > 1) });
      }
      return json({ error: "Unknown action" }, 400);
    }

    if (root === "playback-state") {
      const cur = (await kvGet<Record<string, unknown> | null>("playback_state", null)) || {};
      if (method === "GET") return json({ state: Object.keys(cur).length ? cur : null });
      const patch = await readJson(body);
      const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
      await kvSet("playback_state", next);
      return json({ ok: true, state: next });
    }

    if (root === "media") {
      if (seg[1] === "register" && method === "POST") {
        const b = await readJson(body);
        const items = (b.items as RegisterItem[]) || [];
        if (!Array.isArray(items) || items.length === 0) return json({ error: "Invalid registration payload" }, 400);
        const created = await registerItems(items, b.linkedDirectory as { id: string; name: string; permissionMode?: "read" | "readwrite" } | undefined);
        return json({ ok: true, items: created }, 201);
      }
      const id = seg[1];
      const existing = id ? await idbGet<MediaFileItem>(STORES.media, id) : undefined;
      if (!existing) return json({ error: "File not found" }, 404);

      if (seg[2] === "stream") {
        if (method === "PUT") {
          const b = await readJson(body);
          const content = str(b.content) ?? "";
          const blob = new Blob([content], { type: existing.mimeType || "text/plain" });
          await replaceVaultBlob(id, blob);
          await idbPut(STORES.media, { ...existing, sizeBytes: blob.size, updatedAt: new Date().toISOString() });
          return json({ ok: true });
        }
        if (existing.storageMode !== "vault") return json({ error: "Not a vault file" }, 404);
        const blob = await getVaultBlob(id);
        if (!blob) return json({ error: "Blob missing" }, 404);
        return new Response(blob, { status: 200, headers: { "Content-Type": existing.mimeType || "application/octet-stream" } });
      }

      if (seg[2] === "cover" && method === "POST") {
        const fd = body as FormData;
        const file = fd?.get?.("file");
        if (!(file instanceof Blob)) return json({ error: "No file provided" }, 400);
        const kind = search.get("kind") || "cover";
        if (kind === "subtitle") {
          const raw = await file.text();
          const vtt = srtToVtt(raw);
          const ref = await storeAssetBlob(new Blob([vtt], { type: "text/vtt" }), "sub");
          await releaseCoverRef(existing.subtitleUrl, id);
          const updated = { ...existing, subtitleUrl: ref, updatedAt: new Date().toISOString() };
          await idbPut(STORES.media, updated);
          const item = await withResolvedAssets(updated);
          return json({ ok: true, subtitleUrl: item.subtitleUrl, item });
        }
        const ref = await storeAssetBlob(await downscaleImage(file));
        await releaseCoverRef(existing.coverUrl, id);
        const updated = { ...existing, coverUrl: ref, updatedAt: new Date().toISOString() };
        await idbPut(STORES.media, updated);
        const item = await withResolvedAssets(updated);
        return json({ ok: true, coverUrl: item.coverUrl, item });
      }

      if (method === "GET") return json({ item: await withResolvedAssets(existing) });

      if (method === "PATCH") {
        const d = await readJson(body);
        const now = new Date().toISOString();
        const next: MediaFileItem = { ...existing, updatedAt: now };
        if (str(d.title) !== undefined && str(d.title)!.trim()) next.title = sanitizeFileName(str(d.title)!);
        for (const k of ["artist", "album", "albumArtist", "genre"] as const) {
          if (str(d[k]) !== undefined) next[k] = str(d[k])!.trim();
        }
        if (d.year !== undefined) next.year = (d.year as number | null) ?? null;
        if (d.trackNumber !== undefined) next.trackNumber = (d.trackNumber as number | null) ?? null;
        if (str(d.lyrics) !== undefined) next.lyrics = str(d.lyrics)!;
        if (Array.isArray(d.tags)) next.tags = (d.tags as unknown[]).map(String).slice(0, 50);
        if (d.exif && typeof d.exif === "object") next.exif = d.exif as Record<string, unknown>;
        if (d.folderId !== undefined) next.folderId = (d.folderId as string | null) ?? null;
        if (d.coverUrl !== undefined) {
          const incoming = d.coverUrl as string | null;
          const stored = incoming ? await ingestUrlAsCover(incoming) : null;
          if (stored !== existing.coverUrl) await releaseCoverRef(existing.coverUrl, id);
          next.coverUrl = stored;
        }
        if (d.subtitleUrl !== undefined) next.subtitleUrl = (d.subtitleUrl as string | null) ?? null;
        if (d.opfsPath !== undefined) next.opfsPath = (d.opfsPath as string | null) ?? null;
        if (d.localRelativePath !== undefined) next.localRelativePath = (d.localRelativePath as string | null) ?? null;
        if (d.linkedDirId !== undefined) next.linkedDirId = (d.linkedDirId as string | null) ?? null;
        if (str(d.originalName)?.trim()) next.originalName = sanitizeFileName(str(d.originalName)!);
        if (str(d.dominantColor)) next.dominantColor = str(d.dominantColor)!;
        if (typeof d.isFavorite === "boolean") next.isFavorite = d.isFavorite;
        if (typeof d.isTrashed === "boolean") {
          next.isTrashed = d.isTrashed;
          next.trashedAt = d.isTrashed ? now : null;
        }
        if ((num(d.durationSec) ?? 0) > 0) next.durationSec = num(d.durationSec)!;
        if (d.width !== undefined) next.width = (d.width as number | null) ?? null;
        if (d.height !== undefined) next.height = (d.height as number | null) ?? null;
        if (num(d.lastPositionSec) !== undefined) next.lastPositionSec = num(d.lastPositionSec)!;
        if (d.incrementPlay) {
          next.playCount = (existing.playCount || 0) + 1;
          next.lastPlayedAt = now;
          await idbPut(STORES.history, { id: genId("his"), mediaFileId: id, playedAt: now, listenedSec: 0, completed: false });
        }
        await idbPut(STORES.media, next);
        return json({ ok: true, item: await withResolvedAssets(next) });
      }

      if (method === "DELETE") {
        const permanent = search.get("permanent") === "true";
        if (permanent || existing.isTrashed) {
          await purgeMediaRecords([id]);
          return json({ ok: true, deleted: true, permanent: true });
        }
        const next = { ...existing, isTrashed: true, trashedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        await idbPut(STORES.media, next);
        return json({ ok: true, item: await withResolvedAssets(next), permanent: false });
      }
    }

    if (root === "folders") {
      const now = new Date().toISOString();
      if (seg.length === 1 && method === "POST") {
        const d = await readJson(body);
        const name = str(d.name)?.trim();
        if (!name) return json({ error: "Invalid folder name" }, 400);
        const row: FolderRow = {
          id: genId("fld"), name: sanitizeFileName(name), parentId: (d.parentId as string | null) ?? null,
          description: str(d.description) ?? "", color: str(d.color) ?? "#38bdf8", icon: "folder",
          categoryHint: str(d.categoryHint) ?? "all", isSystem: false, isPinned: false,
          sourceType: str(d.sourceType) ?? "vault", localDirName: null, sortOrder: 50, createdAt: now, updatedAt: now,
        };
        await idbPut(STORES.folders, row);
        return json({ ok: true, folder: { ...row, fileCount: 0, previewImages: [] } }, 201);
      }
      const id = seg[1];
      const cur = id ? await idbGet<FolderRow>(STORES.folders, id) : undefined;
      if (!cur) return json({ error: "Folder not found" }, 404);
      if (method === "PATCH") {
        const d = await readJson(body);
        const next = { ...cur, updatedAt: now };
        if (str(d.name)) next.name = sanitizeFileName(str(d.name)!);
        if (str(d.description) !== undefined) next.description = str(d.description)!;
        if (str(d.color)) next.color = str(d.color)!;
        if (typeof d.isPinned === "boolean") next.isPinned = d.isPinned;
        if (d.parentId !== undefined) next.parentId = (d.parentId as string | null) ?? null;
        await idbPut(STORES.folders, next);
        return json({ ok: true, folder: next });
      }
      if (method === "DELETE") {
        if (cur.isSystem) return json({ error: "System folders cannot be deleted" }, 400);
        const all = await idbGetAll<MediaFileItem>(STORES.media);
        const inside = all.filter((m) => m.folderId === id);
        if (cur.sourceType === "local-handle") {
          await purgeMediaRecords(inside.map((m) => m.id));
          const dirs = (await idbGetAll<LinkedDirectoryRecord>(STORES.linkedDirs)).filter((d) => d.folderId === id);
          await idbDeleteMany(STORES.linkedDirs, dirs.map((d) => d.id));
          await idbDeleteMany(STORES.handles, dirs.map((d) => d.id));
        } else {
          await idbPutMany(STORES.media, inside.map((m) => ({ ...m, folderId: defaultFolderForCategory(m.category) })));
        }
        await idbDelete(STORES.folders, id);
        return json({ ok: true });
      }
    }

    if (root === "playlists") {
      const now = new Date().toISOString();
      if (seg.length === 1 && method === "POST") {
        const d = await readJson(body);
        const name = str(d.name)?.trim();
        if (!name) return json({ error: "Invalid playlist name" }, 400);
        const row: PlaylistRow = {
          id: genId("pl"), name: sanitizeFileName(name), description: str(d.description) ?? "",
          coverUrl: d.coverUrl ? await ingestUrlAsCover(d.coverUrl as string) : null,
          isSmart: false, smartRule: null, sortOrder: 50, manualIds: [], createdAt: now, updatedAt: now,
        };
        await idbPut(STORES.playlists, row);
        return json({ ok: true, playlist: { ...row, itemIds: [], itemCount: 0, previewImages: [] } }, 201);
      }
      const id = seg[1];
      const cur = id ? await idbGet<PlaylistRow>(STORES.playlists, id) : undefined;
      if (!cur) return json({ error: "Playlist not found" }, 404);
      if (method === "PATCH") {
        const d = await readJson(body);
        const next: PlaylistRow = { ...cur, updatedAt: now };
        if (str(d.name)) next.name = sanitizeFileName(str(d.name)!);
        if (str(d.description) !== undefined) next.description = str(d.description)!;
        if (d.coverUrl !== undefined) next.coverUrl = d.coverUrl ? await ingestUrlAsCover(d.coverUrl as string) : null;
        if (!cur.isSmart) {
          if (str(d.addMediaId) && !next.manualIds.includes(str(d.addMediaId)!)) next.manualIds = [...next.manualIds, str(d.addMediaId)!];
          if (str(d.removeMediaId)) next.manualIds = next.manualIds.filter((x) => x !== str(d.removeMediaId));
          if (Array.isArray(d.reorderIds)) next.manualIds = (d.reorderIds as unknown[]).map(String);
        }
        await idbPut(STORES.playlists, next);
        return json({ ok: true });
      }
      if (method === "DELETE") {
        if (cur.isSmart) return json({ error: "Smart playlists cannot be deleted" }, 400);
        await idbDelete(STORES.playlists, id);
        return json({ ok: true });
      }
    }

    if (root === "bookmarks") {
      if (method === "POST") {
        const d = await readJson(body);
        if (!str(d.mediaFileId) || !str(d.label)?.trim()) return json({ error: "Invalid bookmark" }, 400);
        const row: BookmarkRecord = {
          id: genId("bmk"), mediaFileId: str(d.mediaFileId)!, label: str(d.label)!.trim(),
          timestampSec: num(d.timestampSec) ?? 0, endTimestampSec: num(d.endTimestampSec) ?? null,
          pageNumber: num(d.pageNumber) ?? null, note: str(d.note) ?? "", createdAt: new Date().toISOString(),
        };
        await idbPut(STORES.bookmarks, row);
        return json({ ok: true, bookmark: row }, 201);
      }
      if (method === "DELETE") {
        const id = search.get("id");
        if (!id) return json({ error: "Missing id" }, 400);
        await idbDelete(STORES.bookmarks, id);
        return json({ ok: true });
      }
    }

    if (root === "background" && method === "POST") {
      const file = (body as FormData)?.get?.("file");
      if (!(file instanceof Blob)) return json({ error: "No file" }, 400);
      const small = await downscaleImage(file, 1920);
      const url = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(fr.error);
        fr.readAsDataURL(small);
      });
      return json({ ok: true, url });
    }

    return json({ error: "Not found" }, 404);
  } catch (e) {
    console.error("[local-api]", method, path, e);
    return json({ error: e instanceof Error ? e.message : "Local API failure" }, 500);
  }
}

/* ────────────── fetch interception ────────────── */

let installed = false;

export function installLocalApi() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    let raw = "";
    let method = (init?.method || "GET").toUpperCase();
    if (typeof input === "string") raw = input;
    else if (input instanceof URL) raw = input.pathname + input.search;
    else {
      raw = input.url;
      method = (init?.method || input.method || "GET").toUpperCase();
    }
    let pathname = raw;
    let query = "";
    if (/^https?:\/\//.test(raw)) {
      try {
        const u = new URL(raw);
        if (u.origin !== window.location.origin) return orig(input, init);
        pathname = u.pathname;
        query = u.search;
      } catch {
        return orig(input, init);
      }
    } else if (raw.includes("?")) {
      pathname = raw.slice(0, raw.indexOf("?"));
      query = raw.slice(raw.indexOf("?"));
    }
    if (!pathname.startsWith("/api/")) return orig(input, init);
    return handleApi(method, pathname, new URLSearchParams(query), (init?.body ?? null) as Body);
  };
}

export async function getVaultBytesTotal() {
  return blobSizeBytes();
}
