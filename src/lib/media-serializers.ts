import type {
  AppLanguage,
  AppTab,
  FloatingWindowState,
  FolderItem,
  MediaCategory,
  MediaFileItem,
  PlaybackStateRecord,
  PlaylistItemRecord,
  RepeatMode,
  SleepTimerMode,
  StorageMode,
  VideoAspect,
} from "./types";
import { getMediaStreamUrl, safeJsonParse } from "./utils";
import type { folders, mediaFiles, playbackState, playlists } from "@/db/schema";

type MediaRow = typeof mediaFiles.$inferSelect;
type FolderRow = typeof folders.$inferSelect;
type PlaylistRow = typeof playlists.$inferSelect;
type StateRow = typeof playbackState.$inferSelect;

export function serializeMediaFile(row: MediaRow): MediaFileItem {
  let cover = row.coverUrl ?? null;
  if (!cover && row.category === "image" && row.storageMode === "vault") {
    cover = getMediaStreamUrl(row.id);
  }
  return {
    id: row.id,
    title: row.title,
    originalName: row.originalName,
    mimeType: row.mimeType,
    extension: row.extension,
    category: (row.category || "other") as MediaCategory,
    sizeBytes: Number(row.sizeBytes || 0),
    storageMode: (row.storageMode || "vault") as StorageMode,
    vaultFileName: row.vaultFileName ?? null,
    opfsPath: row.opfsPath ?? null,
    localRelativePath: row.localRelativePath ?? null,
    streamUrl: row.streamUrl ?? null,
    linkedDirId: row.linkedDirId ?? null,
    coverUrl: cover,
    subtitleUrl: row.subtitleUrl ?? null,
    durationSec: Number(row.durationSec || 0),
    width: row.width ?? null,
    height: row.height ?? null,
    artist: row.artist ?? "",
    album: row.album ?? "",
    albumArtist: row.albumArtist ?? "",
    genre: row.genre ?? "",
    year: row.year ?? null,
    trackNumber: row.trackNumber ?? null,
    bitrate: row.bitrate ?? null,
    sampleRate: row.sampleRate ?? null,
    lyrics: row.lyrics ?? "",
    tags: safeJsonParse<string[]>(row.tagsJson, []),
    exif: safeJsonParse<Record<string, unknown>>(row.exifJson, {}),
    dominantColor: row.dominantColor ?? "#38bdf8",
    isFavorite: Boolean(row.isFavorite),
    isTrashed: Boolean(row.isTrashed),
    trashedAt: row.trashedAt ? row.trashedAt.toISOString() : null,
    playCount: Number(row.playCount || 0),
    lastPlayedAt: row.lastPlayedAt ? row.lastPlayedAt.toISOString() : null,
    lastPositionSec: Number(row.lastPositionSec || 0),
    folderId: row.folderId ?? null,
    checksum: row.checksum ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeFolder(row: FolderRow, allMedia: MediaFileItem[]): FolderItem {
  const inside = allMedia.filter((m) => !m.isTrashed && m.folderId === row.id);
  const previewImages = inside
    .map((m) => m.coverUrl)
    .filter((u): u is string => Boolean(u))
    .slice(0, 5);

  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId ?? null,
    description: row.description ?? "",
    color: row.color ?? "#38bdf8",
    icon: row.icon ?? "folder",
    categoryHint: row.categoryHint ?? "all",
    isSystem: Boolean(row.isSystem),
    isPinned: Boolean(row.isPinned),
    sourceType: row.sourceType || "vault",
    localDirName: row.localDirName ?? null,
    sortOrder: row.sortOrder ?? 0,
    fileCount: inside.length,
    previewImages,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function resolveSmartPlaylistIds(rule: string | null, allMedia: MediaFileItem[]): string[] {
  const active = allMedia.filter((m) => !m.isTrashed);
  switch (rule) {
    case "favorites":
      return active.filter((m) => m.isFavorite).map((m) => m.id);
    case "most_played":
      return [...active]
        .filter((m) => m.playCount > 0)
        .sort((a, b) => b.playCount - a.playCount)
        .slice(0, 100)
        .map((m) => m.id);
    case "recent_added":
      return [...active]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 100)
        .map((m) => m.id);
    case "recent_played":
      return [...active]
        .filter((m) => Boolean(m.lastPlayedAt))
        .sort((a, b) => new Date(b.lastPlayedAt!).getTime() - new Date(a.lastPlayedAt!).getTime())
        .slice(0, 100)
        .map((m) => m.id);
    case "no_cover":
      return active.filter((m) => !m.coverUrl).map((m) => m.id);
    case "long_media":
      return active.filter((m) => m.durationSec >= 300).map((m) => m.id);
    default:
      return [];
  }
}

export function serializePlaylist(
  row: PlaylistRow,
  manualIds: string[],
  allMedia: MediaFileItem[]
): PlaylistItemRecord {
  const byId = new Map(allMedia.filter((m) => !m.isTrashed).map((m) => [m.id, m]));
  const itemIds = row.isSmart
    ? resolveSmartPlaylistIds(row.smartRule, allMedia)
    : manualIds.filter((id) => byId.has(id));

  const previewImages: string[] = [];
  if (row.coverUrl) previewImages.push(row.coverUrl);
  for (const id of itemIds) {
    if (previewImages.length >= 5) break;
    const c = byId.get(id)?.coverUrl;
    if (c && !previewImages.includes(c)) previewImages.push(c);
  }

  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    coverUrl: row.coverUrl ?? null,
    isSmart: Boolean(row.isSmart),
    smartRule: row.smartRule ?? null,
    sortOrder: row.sortOrder ?? 0,
    itemIds,
    itemCount: itemIds.length,
    previewImages,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializePlaybackState(row: StateRow): PlaybackStateRecord {
  return {
    activeMediaId: row.activeMediaId ?? null,
    activeVideoId: row.activeVideoId ?? null,
    activeDocId: row.activeDocId ?? null,
    queueIds: safeJsonParse<string[]>(row.queueIdsJson, []),
    currentPositionSec: Number(row.currentPositionSec || 0),
    isPlaying: Boolean(row.isPlaying),
    volume: Number(row.volume ?? 0.85),
    isMuted: Boolean(row.isMuted),
    volumeBoost: Number(row.volumeBoost ?? 100),
    playbackRate: Number(row.playbackRate ?? 1),
    repeatMode: (row.repeatMode || "off") as RepeatMode,
    abStartSec: row.abStartSec ?? null,
    abEndSec: row.abEndSec ?? null,
    shuffle: Boolean(row.shuffle),
    sleepTimerEndsAt: row.sleepTimerEndsAt ? Number(row.sleepTimerEndsAt) : null,
    sleepTimerMode: (row.sleepTimerMode || "none") as SleepTimerMode,
    sleepTimerDurationMin: Number(row.sleepTimerDurationMin || 0),
    crossfadeSec: Number(row.crossfadeSec || 0),
    eqEnabled: Boolean(row.eqEnabled),
    eqPreset: row.eqPreset || "normal",
    eqBands: safeJsonParse<number[]>(row.eqBandsJson, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    bassBoost: Number(row.bassBoost || 0),
    trebleBoost: Number(row.trebleBoost || 0),
    reverbLevel: Number(row.reverbLevel || 0),
    virtualizer: Number(row.virtualizer || 0),
    balance: Number(row.balance || 0),
    edgeLighting: Boolean(row.edgeLighting),
    brightness: Number(row.brightness ?? 100),
    videoAspect: (row.videoAspect || "fit") as VideoAspect,
    videoRotation: Number(row.videoRotation || 0),
    videoMirror: Boolean(row.videoMirror),
    subtitleSize: Number(row.subtitleSize ?? 18),
    subtitleOffset: Number(row.subtitleOffset ?? 0),
    activeTab: (row.activeTab || "home") as AppTab,
    openWindows: safeJsonParse<FloatingWindowState[]>(row.openWindowsJson, []),
    playerBgUrl: row.playerBgUrl || "/images/player-bg.jpg",
    polarBgUrl: row.polarBgUrl || "/images/polar-bg.png",
    userName: row.userName || "يوسف",
    language: (row.language === "en" ? "en" : "ar") as AppLanguage,
    gesturesEnabled: Boolean(row.gesturesEnabled),
    updatedAt: row.updatedAt.toISOString(),
  };
}
