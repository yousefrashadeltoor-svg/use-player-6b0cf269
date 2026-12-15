"use client";

import { create } from "zustand";
import { toast } from "sonner";
import type {
  AiClientAction,
  AiCorpusStats,
  AiMessageRecord,
  AppTab,
  BookmarkRecord,
  FloatingWindowState,
  FolderItem,
  LinkedDirectoryRecord,
  MediaFileItem,
  PlaybackStateRecord,
  PlaylistItemRecord,
  RepeatMode,
} from "@/lib/types";
import { EQ_PRESETS } from "@/lib/utils";
import {
  deleteFileFromOpfs,
  getOpfsObjectUrl,
  listOpfsFiles,
} from "@/lib/opfs-storage";
import {
  getHandleState,
  getLocalFileObjectUrl,
  getUnavailableLinkedIds,
  hasKnownHandle,
  isFileSystemAccessSupported,
  refreshHandleStates,
  removeStoredHandle,
  requestHandlePermission,
  restoreHandles,
} from "@/lib/local-fs";
import { audioDsp } from "@/lib/audio-engine";
import { getVaultBlob, installLocalApi } from "@/lib/local-api/server";
import { startCopyImport, startLinkFiles, startLinkFolder } from "@/lib/importer";
import { reportError } from "@/lib/diagnostics";
import { STORES, idbClear, idbGetAll, idbPutMany, idbPut } from "@/lib/local-api/idb";

if (typeof window !== "undefined") installLocalApi();

/** سقف لعناوين Object URL المحلية المفتوحة لتجنّب تضخم الذاكرة. */
const URL_LRU_LIMIT = 24;
const urlOrder: string[] = [];

export interface HistoryRecord {
  id: string;
  mediaFileId: string;
  playedAt: string;
  listenedSec: number;
  completed: boolean;
}

const DEFAULT_PLAYBACK: PlaybackStateRecord = {
  activeMediaId: null,
  activeVideoId: null,
  activeDocId: null,
  queueIds: [],
  currentPositionSec: 0,
  isPlaying: false,
  volume: 0.85,
  isMuted: false,
  volumeBoost: 100,
  playbackRate: 1.0,
  repeatMode: "off",
  abStartSec: null,
  abEndSec: null,
  shuffle: false,
  sleepTimerEndsAt: null,
  sleepTimerMode: "none",
  sleepTimerDurationMin: 0,
  crossfadeSec: 0,
  eqEnabled: true,
  eqPreset: "normal",
  eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bassBoost: 0,
  trebleBoost: 0,
  reverbLevel: 0,
  virtualizer: 0,
  balance: 0,
  edgeLighting: true,
  brightness: 100,
  videoAspect: "fit",
  videoRotation: 0,
  videoMirror: false,
  subtitleSize: 18,
  subtitleOffset: 0,
  activeTab: "home",
  openWindows: [],
  playerBgUrl: "",
  polarBgUrl: "",
  userName: "يوسف",
  language: "ar",
  gesturesEnabled: true,
  updatedAt: new Date().toISOString(),
};

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPatch: Partial<PlaybackStateRecord> = {};
let syncChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!syncChannel) {
    syncChannel = new BroadcastChannel("musicbox_os_sync");
  }
  return syncChannel;
}

function schedulePersist(patch: Partial<PlaybackStateRecord>, immediate = false) {
  pendingPatch = { ...pendingPatch, ...patch };
  const flush = () => {
    const body = pendingPatch;
    pendingPatch = {};
    fetch("/api/playback-state", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => {});
  };
  if (persistTimer) clearTimeout(persistTimer);
  if (immediate) {
    flush();
  } else {
    persistTimer = setTimeout(flush, 350);
  }
}

interface MediaStoreState {
  initialized: boolean;
  isLoading: boolean;
  isImporting: boolean;
  importStatusText: string;
  media: MediaFileItem[];
  folders: FolderItem[];
  playlists: PlaylistItemRecord[];
  bookmarks: BookmarkRecord[];
  linkedDirectories: LinkedDirectoryRecord[];
  history: HistoryRecord[];
  vaultUsage: { totalBytes: number; fileCount: number; coverBytes: number };
  playback: PlaybackStateRecord;

  // Live audio/video player runtime refs & state
  liveTimeSec: number;
  liveDurationSec: number;
  activeAudioUrl: string | null;
  playVideoAsAudio: boolean;
  resolvedUrls: Record<string, string>;
  seekRequestSec: number | null;

  // Navigation & modals
  selectedFolderId: string | null;
  selectedPlaylistId: string | null;
  selectedArtist: string | null;
  selectedAlbum: string | null;
  lightboxMediaId: string | null;
  editingMedia: MediaFileItem | null;
  searchQuery: string;
  commandPaletteOpen: boolean;
  importModalOpen: boolean;
  sleepTimerModalOpen: boolean;
  sidebarOpen: boolean;
  duplicateGroups: string[][];
  hiddenLinkedCount: number;
  hiddenLinkedIds: string[];
  settingsOpen: boolean;
  settingsSection: string;
  menuOpen: boolean;
  aiThinking: boolean;
  aiSteps: Array<{ label: string; status: "run" | "ok" | "warn" | "fail" }>;

  // AI Agent
  aiMessages: AiMessageRecord[];
  aiStats: AiCorpusStats | null;
  aiLoading: boolean;
  lastMatchedFiles: Array<{ id: string; title: string; category: string; artist: string; coverUrl: string | null }>;

  // Actions
  loadLibrary: (preserveRuntime?: boolean) => Promise<void>;
  loadAiHistory: () => Promise<void>;
  updatePlayback: (patch: Partial<PlaybackStateRecord>, immediate?: boolean) => void;
  setActiveTab: (tab: AppTab) => void;
  setLiveTime: (timeSec: number, durationSec?: number) => void;
  requestSeek: (sec: number) => void;
  clearSeekRequest: () => void;

  resolveMediaUrl: (item: MediaFileItem) => Promise<string | null>;
  playAudio: (item: MediaFileItem, customQueueIds?: string[], asVideoAudio?: boolean) => Promise<void>;
  openMedia: (item: MediaFileItem) => Promise<void>;
  togglePlayPause: () => void;
  playNext: () => Promise<void>;
  playPrev: () => Promise<void>;
  cycleRepeatMode: () => void;
  toggleShuffle: () => void;
  setSleepTimer: (mode: "none" | "duration" | "end_of_track", minutes?: number) => void;
  applyEqPreset: (presetKey: string) => void;

  // Floating taskbar windows
  toggleWindow: (type: FloatingWindowState["type"], title: string) => void;
  closeWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  moveWindow: (id: string, x: number, y: number) => void;

  // CRUD
  importFiles: (files: File[], mode: "vault" | "opfs", folderId?: string | null) => Promise<number>;
  addStreamUrl: (title: string, url: string, category: "video" | "audio") => Promise<void>;
  linkDeviceFolder: (existingId?: string) => Promise<number>;
  linkDeviceFiles: () => Promise<boolean>;
  answerAiChoice: (messageId: string, optionId: string) => Promise<void>;
  setAiThinking: (v: boolean) => void;
  setSettingsOpen: (open: boolean, section?: string) => void;
  setMenuOpen: (open: boolean) => void;
  updateMedia: (id: string, patch: Record<string, unknown>) => Promise<MediaFileItem | null>;
  uploadMediaCover: (id: string, file: File) => Promise<string | null>;
  uploadMediaSubtitle: (id: string, file: File) => Promise<string | null>;
  deleteMedia: (id: string, permanent?: boolean) => Promise<void>;
  restoreMedia: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  toggleFavorite: (item: MediaFileItem) => Promise<void>;

  createFolder: (name: string, parentId?: string | null, color?: string) => Promise<void>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;

  createPlaylist: (name: string, description?: string) => Promise<void>;
  renamePlaylist: (id: string, name: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addToPlaylist: (playlistId: string, mediaId: string) => Promise<void>;
  removeFromPlaylist: (playlistId: string, mediaId: string) => Promise<void>;

  addBookmark: (mediaFileId: string, label: string, timestampSec?: number, pageNumber?: number | null) => Promise<void>;
  deleteBookmark: (id: string) => Promise<void>;

  runLibraryAction: (action: "organize_by_type" | "organize_by_artist" | "find_duplicates") => Promise<void>;

  // AI
  sendAiMessage: (message: string, attachedCoverUrl?: string | null) => Promise<void>;
  clearAiChat: () => Promise<void>;
  executeAiActions: (actions: AiClientAction[]) => Promise<void>;

  // Simple UI setters
  setSelectedFolderId: (id: string | null) => void;
  setSelectedPlaylistId: (id: string | null) => void;
  setSelectedArtist: (name: string | null) => void;
  setSelectedAlbum: (name: string | null) => void;
  setLightboxMediaId: (id: string | null) => void;
  setEditingMedia: (item: MediaFileItem | null) => void;
  setSearchQuery: (q: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setImportModalOpen: (open: boolean) => void;
  setSleepTimerModalOpen: (open: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
}

export const useMediaStore = create<MediaStoreState>((set, get) => ({
  initialized: false,
  isLoading: true,
  isImporting: false,
  importStatusText: "",
  media: [],
  folders: [],
  playlists: [],
  bookmarks: [],
  linkedDirectories: [],
  history: [],
  vaultUsage: { totalBytes: 0, fileCount: 0, coverBytes: 0 },
  playback: DEFAULT_PLAYBACK,

  liveTimeSec: 0,
  liveDurationSec: 0,
  activeAudioUrl: null,
  playVideoAsAudio: false,
  resolvedUrls: {},
  seekRequestSec: null,

  selectedFolderId: null,
  selectedPlaylistId: null,
  selectedArtist: null,
  selectedAlbum: null,
  lightboxMediaId: null,
  editingMedia: null,
  searchQuery: "",
  commandPaletteOpen: false,
  importModalOpen: false,
  sleepTimerModalOpen: false,
  sidebarOpen: false,
  duplicateGroups: [],
  hiddenLinkedCount: 0,
  hiddenLinkedIds: [],
  settingsOpen: false,
  settingsSection: "general",
  menuOpen: false,
  aiThinking: false,
  aiSteps: [],

  aiMessages: [],
  aiStats: null,
  aiLoading: false,
  lastMatchedFiles: [],

  loadLibrary: async (preserveRuntime = false) => {
    try {
      const res = await fetch("/api/library", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch library");
      const data = await res.json();

      const current = get();
      let nextPlayback: PlaybackStateRecord = { ...DEFAULT_PLAYBACK, ...(data.playbackState || {}) };
      if (!preserveRuntime) await restoreHandles();
      else void refreshHandleStates();
      // الملفات المرتبطة بمصادر سُحبت صلاحيتها أو اختفت تُخفى تلقائياً (البيانات تبقى محفوظة)
      const unavailable = getUnavailableLinkedIds();
      const allMedia = (data.media || []) as MediaFileItem[];
      const visibleMedia = allMedia.filter((m) => !(m.storageMode === "local-handle" && m.linkedDirId && unavailable.has(m.linkedDirId)));
      const hiddenCount = allMedia.length - visibleMedia.length;
      data.media = visibleMedia;
      set({ hiddenLinkedCount: hiddenCount, hiddenLinkedIds: Array.from(unavailable) });

      if (preserveRuntime && current.initialized) {
        nextPlayback = {
          ...nextPlayback,
          activeTab: current.playback.activeTab,
          isPlaying: current.playback.isPlaying,
          currentPositionSec: current.liveTimeSec || nextPlayback.currentPositionSec,
          openWindows: current.playback.openWindows,
        };
      } else {
        // Check if persistent sleep timer expired while the browser or device was shut down!
        if (
          nextPlayback.sleepTimerMode === "duration" &&
          nextPlayback.sleepTimerEndsAt &&
          nextPlayback.sleepTimerEndsAt <= Date.now()
        ) {
          nextPlayback = {
            ...nextPlayback,
            isPlaying: false,
            sleepTimerMode: "none",
            sleepTimerEndsAt: null,
            sleepTimerDurationMin: 0,
          };
          schedulePersist(
            { isPlaying: false, sleepTimerMode: "none", sleepTimerEndsAt: null, sleepTimerDurationMin: 0 },
            true
          );
          setTimeout(() => {
            toast.info(
              nextPlayback.language === "ar"
                ? "انتهى مؤقت النوم أثناء إغلاق التطبيق وتم إيقاف التشغيل تلقائياً."
                : "Your sleep timer finished while away — playback stayed paused."
            );
          }, 500);
        } else {
          // On initial reload, keep paused until user presses play (autoplay policies), while restoring exact position & track!
          nextPlayback = { ...nextPlayback, isPlaying: false };
        }
      }

      set({
        media: data.media || [],
        folders: data.folders || [],
        playlists: data.playlists || [],
        bookmarks: data.bookmarks || [],
        linkedDirectories: data.linkedDirectories || [],
        history: data.history || [],
        vaultUsage: data.vaultUsage || { totalBytes: 0, fileCount: 0, coverBytes: 0 },
        playback: nextPlayback,
        liveTimeSec: preserveRuntime ? current.liveTimeSec : nextPlayback.currentPositionSec,
        initialized: true,
        isLoading: false,
      });

      audioDsp.applyParams({
        eqEnabled: nextPlayback.eqEnabled,
        eqBands: nextPlayback.eqBands,
        bassBoost: nextPlayback.bassBoost,
        trebleBoost: nextPlayback.trebleBoost,
        reverbLevel: nextPlayback.reverbLevel,
        virtualizer: nextPlayback.virtualizer,
        balance: nextPlayback.balance,
        volumeBoost: nextPlayback.volumeBoost,
      });

      // Restore active audio URL if available and not yet resolved
      if (!preserveRuntime && nextPlayback.activeMediaId) {
        const active = (data.media as MediaFileItem[]).find((m) => m.id === nextPlayback.activeMediaId && !m.isTrashed);
        if (active && (active.storageMode === "vault" || active.storageMode === "stream" || active.storageMode === "opfs")) {
          const url = await get().resolveMediaUrl(active);
          if (url) {
            set({ activeAudioUrl: url, liveDurationSec: active.durationSec || 0 });
          }
        }
      }
    } catch (e) {
      console.error("loadLibrary error:", e);
      set({ isLoading: false, initialized: true });
    }
  },

  loadAiHistory: async () => {
    try {
      const rows = await idbGetAll<AiMessageRecord>(STORES.aiMessages);
      const { getAiStats } = await import("@/lib/ai/engine");
      set({ aiMessages: rows.sort((x, y) => x.createdAt.localeCompare(y.createdAt)).slice(-120), aiStats: getAiStats() });
    } catch {
      // ignore
    }
  },

  updatePlayback: (patch, immediate = false) => {
    set((state) => {
      const next = { ...state.playback, ...patch, updatedAt: new Date().toISOString() };
      audioDsp.applyParams({
        eqEnabled: next.eqEnabled,
        eqBands: next.eqBands,
        bassBoost: next.bassBoost,
        trebleBoost: next.trebleBoost,
        reverbLevel: next.reverbLevel,
        virtualizer: next.virtualizer,
        balance: next.balance,
        volumeBoost: next.volumeBoost,
      });
      return { playback: next };
    });
    schedulePersist(patch, immediate);
    getSyncChannel()?.postMessage({ type: "PLAYBACK_PATCH", patch });
  },

  setActiveTab: (tab) => {
    get().updatePlayback({ activeTab: tab }, false);
    set({ sidebarOpen: false });
  },

  setLiveTime: (timeSec, durationSec) => {
    set((s) => ({
      liveTimeSec: timeSec,
      liveDurationSec: durationSec !== undefined && Number.isFinite(durationSec) && durationSec > 0 ? durationSec : s.liveDurationSec,
    }));
  },

  requestSeek: (sec) => set({ seekRequestSec: Math.max(0, sec) }),
  clearSeekRequest: () => set({ seekRequestSec: null }),

  resolveMediaUrl: async (item) => {
    const ar = get().playback.language === "ar";
    if (item.storageMode === "stream") return item.streamUrl || null;
    const cached = get().resolvedUrls[item.id];
    if (cached) return cached;

    const remember = (url: string) => {
      urlOrder.push(item.id);
      const keep = new Set([get().playback.activeMediaId, get().playback.activeVideoId, get().playback.activeDocId, get().lightboxMediaId, item.id]);
      while (urlOrder.length > URL_LRU_LIMIT) {
        const victim = urlOrder.shift()!;
        if (keep.has(victim)) { urlOrder.push(victim); if (urlOrder.every((x) => keep.has(x))) break; continue; }
        const old = get().resolvedUrls[victim];
        if (old && old.startsWith("blob:") && item.storageMode !== "local-handle") URL.revokeObjectURL(old);
        set((st) => {
          const next = { ...st.resolvedUrls };
          delete next[victim];
          return { resolvedUrls: next };
        });
      }
      set((st) => ({ resolvedUrls: { ...st.resolvedUrls, [item.id]: url } }));
      return url;
    };

    try {
      if (item.storageMode === "vault") {
        const blob = await getVaultBlob(item.id, item.mimeType);
        if (!blob) {
          const rec = await reportError("storage", "idb-blob-missing", new Error("NotFoundError: blob chunks missing"), { id: item.id, name: item.originalName });
          toast.error(ar ? `تعذر العثور على بيانات الملف في IndexedDB — رقم الخطأ ${rec.code}` : `File data missing in IndexedDB — error ${rec.code}`);
          return null;
        }
        return remember(URL.createObjectURL(blob));
      }

      if (item.storageMode === "opfs" && item.opfsPath) {
        let url = await getOpfsObjectUrl(item.opfsPath);
        if (!url) {
          // استعادة تلقائية: ابحث عن الملف بالاسم/الحجم داخل OPFS وأعد ربطه
          const files = await listOpfsFiles();
          const safe = item.originalName.replace(/[^a-zA-Z0-9._-]/g, "_");
          const hit = files.find((f) => f.path.startsWith("musicbox_media/") && (f.name.includes(item.id) || f.name.endsWith(safe)) && f.sizeBytes === item.sizeBytes);
          if (hit) {
            await fetch(`/api/media/${encodeURIComponent(item.id)}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ opfsPath: hit.path }),
            });
            url = await getOpfsObjectUrl(hit.path);
            if (url) {
              toast.success(ar ? "تمت استعادة مرجع الملف في OPFS تلقائياً" : "OPFS reference auto-recovered");
              void get().loadLibrary(true);
            }
          }
        }
        if (url) return remember(url);
        const rec = await reportError("storage", "opfs-file-missing", new Error("NotFoundError: OPFS file missing"), { id: item.id, name: item.originalName, path: item.opfsPath });
        toast.error(ar ? `تعذر العثور على الملف داخل OPFS — رقم الخطأ ${rec.code}. افتح الإعدادات ← التخزين لإعادة الربط.` : `File missing in OPFS — error ${rec.code}`);
        return null;
      }

      if (item.storageMode === "local-handle" && item.linkedDirId && item.localRelativePath) {
        const state = getHandleState(item.linkedDirId);
        if (state === "prompt" || (state === "missing" && hasKnownHandle(item.linkedDirId))) {
          toast.warning(ar ? "صلاحية الوصول لهذا الملف تحتاج تجديداً" : "Access permission needs renewal", {
            action: {
              label: ar ? "منح الإذن" : "Grant",
              onClick: () => {
                void requestHandlePermission(item.linkedDirId!).then((ok) => {
                  if (ok) void get().loadLibrary(true);
                });
              },
            },
          });
          return null;
        }
        const url = await getLocalFileObjectUrl(item.linkedDirId, item.localRelativePath);
        if (url) return remember(url);
        const rec = await reportError("fs", "local-handle-unavailable", new Error("NotAllowedError: local handle"), { id: item.id, state });
        toast.warning(ar ? `تعذر فتح الملف من جهازك (رقم ${rec.code}). جدّد الصلاحية من الإعدادات ← التخزين.` : `Cannot open local file (${rec.code}). Renew permission in Settings → Storage.`);
        return null;
      }
    } catch (e) {
      const rec = await reportError("playback", "resolve-url", e, { id: item.id, mode: item.storageMode });
      toast.error(ar ? `تعذر فتح الملف — رقم الخطأ ${rec.code}` : `Cannot open file — error ${rec.code}`);
    }
    return null;
  },

  playAudio: async (item, customQueueIds, asVideoAudio = false) => {
    const url = await get().resolveMediaUrl(item);
    if (!url) return;

    const allAudioIds = get()
      .media.filter((m) => !m.isTrashed && (m.category === "audio" || (asVideoAudio && m.id === item.id)))
      .map((m) => m.id);
    const queue = customQueueIds && customQueueIds.length > 0 ? customQueueIds : allAudioIds.includes(item.id) ? allAudioIds : [item.id, ...allAudioIds];

    set({
      activeAudioUrl: url,
      liveTimeSec: item.lastPositionSec > 2 && item.lastPositionSec < (item.durationSec || 999999) - 5 ? item.lastPositionSec : 0,
      liveDurationSec: item.durationSec || 0,
      playVideoAsAudio: asVideoAudio || item.category === "video",
    });

    get().updatePlayback(
      {
        activeMediaId: item.id,
        queueIds: queue,
        isPlaying: true,
        currentPositionSec: 0,
        abStartSec: null,
        abEndSec: null,
      },
      true
    );

    fetch(`/api/media/${encodeURIComponent(item.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ incrementPlay: true }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.item) {
          set((s) => ({ media: s.media.map((m) => (m.id === item.id ? d.item : m)) }));
        }
      })
      .catch(() => {});
  },

  openMedia: async (item) => {
    if (item.category === "audio") {
      await get().playAudio(item);
      get().setActiveTab("player");
      return;
    }
    if (item.category === "video") {
      const url = await get().resolveMediaUrl(item);
      if (!url) return;
      get().updatePlayback({ activeVideoId: item.id, isPlaying: false, activeTab: "videos" }, true);
      fetch(`/api/media/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ incrementPlay: true }),
      }).catch(() => {});
      return;
    }
    if (item.category === "image") {
      set({ lightboxMediaId: item.id });
      return;
    }
    if (item.category === "document") {
      get().updatePlayback({ activeDocId: item.id, activeTab: "documents" }, true);
      return;
    }
    const url = await get().resolveMediaUrl(item);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  },

  togglePlayPause: () => {
    const s = get();
    if (!s.playback.activeMediaId) {
      const first = s.media.find((m) => !m.isTrashed && m.category === "audio");
      if (first) void s.playAudio(first);
      return;
    }
    s.updatePlayback({ isPlaying: !s.playback.isPlaying }, true);
  },

  playNext: async () => {
    const s = get();
    const activeItems = s.media.filter((m) => !m.isTrashed);
    const byId = new Map(activeItems.map((m) => [m.id, m]));
    const queue = (s.playback.queueIds.length ? s.playback.queueIds : activeItems.filter((m) => m.category === "audio").map((m) => m.id)).filter((id) =>
      byId.has(id)
    );
    if (queue.length === 0) return;

    let nextId: string;
    if (s.playback.shuffle && queue.length > 1) {
      const others = queue.filter((id) => id !== s.playback.activeMediaId);
      nextId = others[Math.floor(Math.random() * others.length)];
    } else {
      const idx = queue.indexOf(s.playback.activeMediaId || "");
      nextId = queue[(idx + 1) % queue.length];
    }
    const nextItem = byId.get(nextId);
    if (nextItem) await s.playAudio(nextItem, queue);
  },

  playPrev: async () => {
    const s = get();
    if (s.liveTimeSec > 4) {
      s.requestSeek(0);
      return;
    }
    const activeItems = s.media.filter((m) => !m.isTrashed);
    const byId = new Map(activeItems.map((m) => [m.id, m]));
    const queue = (s.playback.queueIds.length ? s.playback.queueIds : activeItems.filter((m) => m.category === "audio").map((m) => m.id)).filter((id) =>
      byId.has(id)
    );
    if (queue.length === 0) return;
    const idx = queue.indexOf(s.playback.activeMediaId || "");
    const prevId = queue[(idx - 1 + queue.length) % queue.length];
    const prevItem = byId.get(prevId);
    if (prevItem) await s.playAudio(prevItem, queue);
  },

  cycleRepeatMode: () => {
    const order: RepeatMode[] = ["off", "all", "one"];
    const curr = get().playback.repeatMode;
    const next = curr === "ab" ? "off" : order[(order.indexOf(curr) + 1) % order.length];
    get().updatePlayback({ repeatMode: next, abStartSec: null, abEndSec: null }, true);
    const ar = get().playback.language === "ar";
    const label =
      next === "off"
        ? ar ? "التكرار: متوقف" : "Repeat: Off"
        : next === "all"
          ? ar ? "التكرار الدائم: جميع المقاطع" : "Repeat: All (Saved)"
          : ar ? "التكرار الدائم: المقطع الحالي" : "Repeat: One (Saved)";
    toast.success(label);
  },

  toggleShuffle: () => {
    const next = !get().playback.shuffle;
    get().updatePlayback({ shuffle: next }, true);
    const ar = get().playback.language === "ar";
    toast.success(next ? (ar ? "تم تفعيل التشغيل العشوائي" : "Shuffle On") : (ar ? "تم إيقاف التشغيل العشوائي" : "Shuffle Off"));
  },

  setSleepTimer: (mode, minutes = 30) => {
    const ar = get().playback.language === "ar";
    if (mode === "none") {
      get().updatePlayback({ sleepTimerMode: "none", sleepTimerEndsAt: null, sleepTimerDurationMin: 0 }, true);
      toast.info(ar ? "تم إلغاء مؤقت النوم" : "Sleep timer cancelled");
      return;
    }
    if (mode === "end_of_track") {
      get().updatePlayback({ sleepTimerMode: "end_of_track", sleepTimerEndsAt: null, sleepTimerDurationMin: 0 }, true);
      toast.success(ar ? "سيتوقف التشغيل عند نهاية المقطع الحالي" : "Will stop at end of current track");
      return;
    }
    const endsAt = Date.now() + minutes * 60 * 1000;
    get().updatePlayback({ sleepTimerMode: "duration", sleepTimerEndsAt: endsAt, sleepTimerDurationMin: minutes }, true);
    toast.success(
      ar
        ? `تم ضبط مؤقت النوم الدائم على ${minutes} دقيقة (يظل محفوظاً بعد الإغلاق)`
        : `Persistent sleep timer set for ${minutes} min`
    );
  },

  applyEqPreset: (presetKey) => {
    const preset = EQ_PRESETS[presetKey] || EQ_PRESETS.normal;
    get().updatePlayback({ eqEnabled: true, eqPreset: presetKey, eqBands: [...preset.bands] }, true);
  },

  toggleWindow: (type, title) => {
    const existing = get().playback.openWindows.find((w) => w.type === type);
    if (existing) {
      const next = get().playback.openWindows.map((w) =>
        w.id === existing.id ? { ...w, minimized: !w.minimized } : w
      );
      get().updatePlayback({ openWindows: next }, false);
      return;
    }
    const offset = get().playback.openWindows.length * 28;
    const newWin: FloatingWindowState = {
      id: `win_${type}`,
      type,
      title,
      minimized: false,
      x: 40 + offset,
      y: 84 + offset,
      width: type === "mini-video" ? 380 : 360,
      height: type === "mini-video" ? 240 : 420,
    };
    get().updatePlayback({ openWindows: [...get().playback.openWindows, newWin] }, false);
  },

  closeWindow: (id) => {
    get().updatePlayback({ openWindows: get().playback.openWindows.filter((w) => w.id !== id) }, false);
  },

  minimizeWindow: (id) => {
    get().updatePlayback(
      {
        openWindows: get().playback.openWindows.map((w) => (w.id === id ? { ...w, minimized: !w.minimized } : w)),
      },
      false
    );
  },

  moveWindow: (id, x, y) => {
    set((s) => ({
      playback: {
        ...s.playback,
        openWindows: s.playback.openWindows.map((w) => (w.id === id ? { ...w, x, y } : w)),
      },
    }));
  },

  importFiles: async (files, mode, folderId = null) => {
    if (!files || files.length === 0) return 0;
    const dest = mode === "opfs" ? "opfs" : "idb";
    await startCopyImport(files, dest, folderId, async () => {
      await get().loadLibrary(true);
    });
    return files.length;
  },

  addStreamUrl: async (title, url, category) => {
    const ar = get().playback.language === "ar";
    const ext = url.includes(".m3u8") ? "m3u8" : category === "video" ? "mp4" : "mp3";
    const res = await fetch("/api/media/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [
          {
            title: title.trim() || "Live Stream",
            originalName: `${title.trim() || "stream"}.${ext}`,
            mimeType: ext === "m3u8" ? "application/vnd.apple.mpegurl" : category === "video" ? "video/mp4" : "audio/mpeg",
            sizeBytes: 0,
            storageMode: "stream",
            streamUrl: url.trim(),
          },
        ],
      }),
    });
    if (res.ok) {
      await get().loadLibrary(true);
      toast.success(ar ? "تمت إضافة رابط البث بنجاح" : "Stream URL added");
    } else {
      toast.error(ar ? "تعذر إضافة الرابط" : "Failed to add stream");
    }
  },

  linkDeviceFolder: async (existingId) => {
    const ar = get().playback.language === "ar";
    if (!isFileSystemAccessSupported()) {
      toast.info(
        ar
          ? "متصفحك لا يدعم الوصول الدائم للمجلدات (File System Access API — Chrome/Edge). استخدم «استيراد نسخة» بدلاً من ذلك."
          : "Persistent folder access needs Chrome/Edge. Use Import copy instead."
      );
      return 0;
    }
    if (existingId) {
      const ok = await requestHandlePermission(existingId, "read");
      await get().loadLibrary(true);
      if (ok) toast.success(ar ? "تم تجديد صلاحية المجلد" : "Permission renewed");
      else toast.error(ar ? "لم تُمنح الصلاحية" : "Permission not granted");
      return ok ? 1 : 0;
    }
    const done = await startLinkFolder(async () => {
      await get().loadLibrary(true);
    });
    return done ? 1 : 0;
  },

  linkDeviceFiles: async () => {
    const ar = get().playback.language === "ar";
    if (typeof window === "undefined" || !("showOpenFilePicker" in window)) {
      toast.info(ar ? "فتح الملفات مباشرة يحتاج Chrome/Edge. استخدم «استيراد نسخة»." : "Direct file open needs Chrome/Edge.");
      return false;
    }
    return startLinkFiles(null, async () => {
      await get().loadLibrary(true);
    });
  },

  updateMedia: async (id, patch) => {
    const res = await fetch(`/api/media/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    const data = await res.json();
    await get().loadLibrary(true);
    return data.item ?? null;
  },

  uploadMediaCover: async (id, file) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/media/${encodeURIComponent(id)}/cover`, { method: "POST", body: fd });
    if (!res.ok) return null;
    const data = await res.json();
    await get().loadLibrary(true);
    toast.success(get().playback.language === "ar" ? "تم تحديث صورة الغلاف" : "Cover art updated");
    return data.coverUrl ?? null;
  },

  uploadMediaSubtitle: async (id, file) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/media/${encodeURIComponent(id)}/cover?kind=subtitle`, { method: "POST", body: fd });
    if (!res.ok) return null;
    const data = await res.json();
    await get().loadLibrary(true);
    toast.success(get().playback.language === "ar" ? "تم تحميل ملف الترجمة" : "Subtitle loaded");
    return data.subtitleUrl ?? null;
  },

  deleteMedia: async (id, permanent = false) => {
    const item = get().media.find((m) => m.id === id);
    if (permanent && item?.storageMode === "opfs" && item.opfsPath) {
      await deleteFileFromOpfs(item.opfsPath);
    }
    const res = await fetch(`/api/media/${encodeURIComponent(id)}${permanent ? "?permanent=true" : ""}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await get().loadLibrary(true);
      const ar = get().playback.language === "ar";
      toast.success(permanent ? (ar ? "تم حذف الملف نهائياً" : "Deleted permanently") : (ar ? "تم النقل إلى سلة المحذوفات" : "Moved to Trash"));
    }
  },

  restoreMedia: async (id) => {
    await get().updateMedia(id, { isTrashed: false });
    toast.success(get().playback.language === "ar" ? "تم استرجاع الملف" : "File restored");
  },

  emptyTrash: async () => {
    const trashedOpfs = get().media.filter((m) => m.isTrashed && m.storageMode === "opfs" && m.opfsPath);
    for (const m of trashedOpfs) {
      if (m.opfsPath) await deleteFileFromOpfs(m.opfsPath);
    }
    await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "empty_trash" }),
    });
    await get().loadLibrary(true);
    toast.success(get().playback.language === "ar" ? "تم إفراغ سلة المحذوفات" : "Trash emptied");
  },

  toggleFavorite: async (item) => {
    const next = !item.isFavorite;
    set((s) => ({
      media: s.media.map((m) => (m.id === item.id ? { ...m, isFavorite: next } : m)),
    }));
    await fetch(`/api/media/${encodeURIComponent(item.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: next }),
    });
    await get().loadLibrary(true);
  },

  createFolder: async (name, parentId = null, color = "#38bdf8") => {
    const res = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parentId, color }),
    });
    if (res.ok) {
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? `تم إنشاء مجلد «${name}»` : `Created folder "${name}"`);
    }
  },

  renameFolder: async (id, name) => {
    const res = await fetch(`/api/folders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? "تمت إعادة تسمية المجلد" : "Folder renamed");
    }
  },

  deleteFolder: async (id) => {
    const res = await fetch(`/api/folders/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      if (get().selectedFolderId === id) set({ selectedFolderId: null });
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? "تم حذف المجلد" : "Folder deleted");
    } else {
      toast.error(get().playback.language === "ar" ? "لا يمكن حذف مجلدات النظام الأساسية" : "Cannot delete system folder");
    }
  },

  createPlaylist: async (name, description = "") => {
    const res = await fetch("/api/playlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description }),
    });
    if (res.ok) {
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? `تم إنشاء قائمة «${name}»` : `Created playlist "${name}"`);
    }
  },

  renamePlaylist: async (id, name) => {
    const res = await fetch(`/api/playlists/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? "تم تحديث اسم القائمة" : "Playlist renamed");
    }
  },

  deletePlaylist: async (id) => {
    const res = await fetch(`/api/playlists/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      if (get().selectedPlaylistId === id) set({ selectedPlaylistId: null });
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? "تم حذف قائمة التشغيل" : "Playlist deleted");
    }
  },

  addToPlaylist: async (playlistId, mediaId) => {
    const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addMediaId: mediaId }),
    });
    if (res.ok) {
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? "تمت الإضافة لقائمة التشغيل" : "Added to playlist");
    }
  },

  removeFromPlaylist: async (playlistId, mediaId) => {
    const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ removeMediaId: mediaId }),
    });
    if (res.ok) {
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? "تمت الإزالة من القائمة" : "Removed from playlist");
    }
  },

  addBookmark: async (mediaFileId, label, timestampSec = 0, pageNumber = null) => {
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaFileId, label, timestampSec, pageNumber }),
    });
    if (res.ok) {
      await get().loadLibrary(true);
      toast.success(get().playback.language === "ar" ? "تم حفظ العلامة المرجعية" : "Bookmark saved");
    }
  },

  deleteBookmark: async (id) => {
    await fetch(`/api/bookmarks?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await get().loadLibrary(true);
  },

  runLibraryAction: async (action) => {
    const ar = get().playback.language === "ar";
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (action === "find_duplicates") {
      set({ duplicateGroups: data.groups || [] });
      toast.info(
        data.groups?.length
          ? ar ? `تم العثور على ${data.groups.length} مجموعة ملفات مكررة` : `Found ${data.groups.length} duplicate group(s)`
          : ar ? "لا توجد ملفات مكررة!" : "No duplicate files found!"
      );
      return;
    }
    await get().loadLibrary(true);
    toast.success(
      ar ? `تم التنظيم التلقائي بنجاح (تم نقل ${data.moved || 0} ملف)` : `Auto-organized (${data.moved || 0} moved)`
    );
  },

  sendAiMessage: async (message, attachedCoverUrl = null) => {
    const text = message.trim();
    if (!text && !attachedCoverUrl) return;
    set({ aiLoading: true, aiSteps: [] });
    try {
      const { runAiTurn } = await import("@/lib/ai/engine");
      const turn = await runAiTurn(text, attachedCoverUrl, (steps) => set({ aiSteps: steps }));
      set((st) => ({
        aiMessages: turn.cleared ? [turn.assistantMessage] : [...st.aiMessages, turn.userMessage, turn.assistantMessage],
        lastMatchedFiles: turn.matchedFiles,
      }));
      await get().executeAiActions(turn.actions);
    } catch (e) {
      const rec = await reportError("ai", "run-turn", e);
      toast.error(get().playback.language === "ar" ? `تعذر تنفيذ الأمر — رقم الخطأ ${rec.code}` : `AI command failed — ${rec.code}`);
    } finally {
      set({ aiLoading: false, aiSteps: [] });
    }
  },

  answerAiChoice: async (messageId, optionId) => {
    set({ aiLoading: true, aiSteps: [] });
    try {
      const { resolveAiChoice } = await import("@/lib/ai/engine");
      const turn = await resolveAiChoice(messageId, optionId, (steps) => set({ aiSteps: steps }));
      set((st) => ({
        aiMessages: [...st.aiMessages.map((m) => (m.id === messageId ? { ...m, choices: undefined } : m)), turn.assistantMessage],
        lastMatchedFiles: turn.matchedFiles,
      }));
      await get().executeAiActions(turn.actions);
    } finally {
      set({ aiLoading: false, aiSteps: [] });
    }
  },

  clearAiChat: async () => {
    await idbClear(STORES.aiMessages);
    const { resetAiContext } = await import("@/lib/ai/engine");
    resetAiContext();
    set({ aiMessages: [], lastMatchedFiles: [] });
  },

  setAiThinking: (v) => set({ aiThinking: v }),
  setSettingsOpen: (open, section) => set({ settingsOpen: open, settingsSection: section ?? get().settingsSection }),
  setMenuOpen: (open) => set({ menuOpen: open }),

  executeAiActions: async (actions) => {
    for (const act of actions) {
      const s = get();
      const p = act.payload || {};
      switch (act.type) {
        case "REFRESH_LIBRARY":
          await s.loadLibrary(true);
          break;
        case "PLAY_FILE": {
          const item = s.media.find((m) => m.id === String(p.id));
          if (item) await s.playAudio(item);
          break;
        }
        case "OPEN_FILE": {
          const item = s.media.find((m) => m.id === String(p.id));
          if (item) await s.openMedia(item);
          break;
        }
        case "PLAY_QUEUE": {
          const pl = s.playlists.find((x) => x.id === String(p.playlistId));
          if (pl && pl.itemIds.length > 0) {
            const first = s.media.find((m) => m.id === pl.itemIds[0]);
            if (first) await s.playAudio(first, pl.itemIds);
          }
          break;
        }
        case "PAUSE":
          s.updatePlayback({ isPlaying: false }, true);
          break;
        case "RESUME":
          s.updatePlayback({ isPlaying: true }, true);
          break;
        case "NEXT":
          await s.playNext();
          break;
        case "PREV":
          await s.playPrev();
          break;
        case "SEEK_DELTA":
          s.requestSeek(Math.max(0, s.liveTimeSec + Number(p.deltaSec || 10)));
          break;
        case "SEEK_TO":
          s.requestSeek(Math.max(0, Number(p.sec || 0)));
          break;
        case "SET_VOLUME":
          s.updatePlayback({ volume: Number(p.volume ?? 0.8), isMuted: Number(p.volume) === 0 }, true);
          break;
        case "VOLUME_DELTA":
          s.updatePlayback({ volume: Math.max(0, Math.min(1, s.playback.volume + Number(p.delta || 0.1))), isMuted: false }, true);
          break;
        case "TOGGLE_MUTE":
          s.updatePlayback({ isMuted: !s.playback.isMuted }, true);
          break;
        case "SET_VOLUME_BOOST":
          s.updatePlayback({ volumeBoost: Number(p.boost || 150) }, true);
          break;
        case "SET_SPEED":
          s.updatePlayback({ playbackRate: Number(p.rate || 1) }, true);
          break;
        case "SET_REPEAT":
          s.updatePlayback({ repeatMode: (p.mode as RepeatMode) || "all" }, true);
          break;
        case "TOGGLE_SHUFFLE":
          s.updatePlayback({ shuffle: Boolean(p.shuffle) }, true);
          break;
        case "SET_SLEEP_TIMER":
          s.updatePlayback(
            {
              sleepTimerMode: (p.mode as "duration" | "end_of_track") || "duration",
              sleepTimerEndsAt: p.endsAt ? Number(p.endsAt) : null,
              sleepTimerDurationMin: Number(p.minutes || 0),
            },
            true
          );
          break;
        case "CANCEL_SLEEP_TIMER":
          s.updatePlayback({ sleepTimerMode: "none", sleepTimerEndsAt: null, sleepTimerDurationMin: 0 }, true);
          break;
        case "SET_EQ_PRESET":
          s.updatePlayback(
            { eqEnabled: true, eqPreset: String(p.preset || "normal"), eqBands: (p.bands as number[]) || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
            true
          );
          break;
        case "SET_BASS":
          s.updatePlayback({ eqEnabled: true, bassBoost: Number(p.value || 0) }, true);
          break;
        case "SET_REVERB":
          s.updatePlayback({ eqEnabled: true, reverbLevel: Number(p.value || 0), virtualizer: Math.min(100, Number(p.value || 0) + 15) }, true);
          break;
        case "SET_BRIGHTNESS":
          s.updatePlayback({ brightness: Number(p.brightness || 100) }, true);
          break;
        case "SET_ASPECT":
          s.updatePlayback({ videoAspect: (p.aspect as PlaybackStateRecord["videoAspect"]) || "fit" }, true);
          break;
        case "ROTATE_VIDEO":
          s.updatePlayback({ videoRotation: (s.playback.videoRotation + 90) % 360 }, true);
          break;
        case "TOGGLE_PIP":
          s.toggleWindow("mini-video", s.playback.language === "ar" ? "المشغل العائم" : "Floating Player");
          break;
        case "TOGGLE_EDGE_LIGHTING":
          s.updatePlayback({ edgeLighting: Boolean(p.enabled) }, true);
          break;
        case "NAVIGATE_TAB":
          if (p.tab) s.setActiveTab(p.tab as AppTab);
          break;
        case "OPEN_IMPORT":
          set({ importModalOpen: true });
          break;
        case "OPEN_FOLDER_PICKER":
          void s.linkDeviceFolder();
          break;
        case "SWITCH_LANGUAGE":
          s.updatePlayback({ language: p.language === "en" ? "en" : "ar" }, true);
          break;
        case "CLEAR_CHAT":
          break;
        case "SET_SEARCH":
          set({ searchQuery: String(p.query || "") });
          break;
      }
    }
  },

  setSelectedFolderId: (id) => set({ selectedFolderId: id }),
  setSelectedPlaylistId: (id) => set({ selectedPlaylistId: id }),
  setSelectedArtist: (name) => set({ selectedArtist: name }),
  setSelectedAlbum: (name) => set({ selectedAlbum: name }),
  setLightboxMediaId: (id) => set({ lightboxMediaId: id }),
  setEditingMedia: (item) => set({ editingMedia: item }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setImportModalOpen: (open) => set({ importModalOpen: open }),
  setSleepTimerModalOpen: (open) => set({ sleepTimerModalOpen: open }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
}));
