"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CopyCheck,
  Database,
  FileText,
  Film,
  FolderOpen,
  Grid2X2,
  HardDrive,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useMediaStore } from "@/store/use-media-store";
import { ProVideoPlayer } from "@/components/video/pro-video-player";
import { SkinnedVideoPlayer } from "@/components/video/skinned-video-player";
import { usePrefs } from "@/lib/prefs";
import { TimeMachine } from "@/components/gallery/time-machine";
import { DocumentViewer } from "@/components/documents/document-viewer";
import { MediaItemRow } from "@/components/shared/media-item-row";
import { formatBytes, formatDuration, formatShortDate } from "@/lib/utils";
import {
  clearAllOpfsFiles,
  getStorageEstimateInfo,
  requestPersistentStorage,
  type StorageEstimateInfo,
} from "@/lib/opfs-storage";
import { isDirectoryHandleActive } from "@/lib/local-fs";

export function VideosView() {
  const { media, playback, updatePlayback, setImportModalOpen } = useMediaStore();
  const isAr = playback.language === "ar";
  const videoSkin = usePrefs((p) => p.videoSkin);
  const videos = useMemo(() => media.filter((m) => !m.isTrashed && m.category === "video"), [media]);
  const activeVideo = videos.find((v) => v.id === playback.activeVideoId) || videos[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{isAr ? "مشغل ومكتبة الفيديو" : "Video Player & Library"}</h1>
          <p className="text-xs text-white/50">
            {isAr
              ? "إيماءات السحب للصوت والإضاءة والتقديم · ترجمات SRT/VTT · تشغيل كصوت · نافذة عائمة · HLS"
              : "Gesture controls for volume, brightness & seek · SRT/VTT · Audio-only · Floating window · HLS"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setImportModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
        >
          <Upload className="h-3.5 w-3.5" />
          {isAr ? "استيراد فيديو / HLS" : "Import Video / HLS"}
        </button>
      </div>

      {activeVideo ? (
        videoSkin === "pro" ? <ProVideoPlayer video={activeVideo} /> : <SkinnedVideoPlayer video={activeVideo} />
      ) : (
        <div className="rounded-3xl border border-dashed border-white/12 bg-[#1a1a1c] py-16 text-center space-y-3">
          <Film className="h-10 w-10 text-white/25 mx-auto" />
          <p className="text-sm text-white/80">{isAr ? "لا توجد فيديوهات في مكتبتك بعد" : "No videos in your library yet"}</p>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
          >
            {isAr ? "إضافة فيديو الآن" : "Add Video Now"}
          </button>
        </div>
      )}

      {videos.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {videos.map((v) => {
            const isCurr = activeVideo?.id === v.id;
            const resumePct = v.durationSec > 0 ? Math.min(100, (v.lastPositionSec / v.durationSec) * 100) : 0;
            return (
              <motion.button
                key={v.id}
                type="button"
                whileHover={{ y: -2 }}
                onClick={() => updatePlayback({ activeVideoId: v.id, isPlaying: false }, true)}
                className={`group overflow-hidden rounded-2xl border bg-[#1c1c1e] text-start transition-all ${
                  isCurr ? "border-sky-400/60 ring-1 ring-sky-400/40" : "border-white/8 hover:border-white/20"
                }`}
              >
                <div className="relative aspect-video w-full bg-black overflow-hidden">
                  {v.coverUrl ? (
                    <img src={v.coverUrl} alt={v.title} className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-purple-950/50 to-black">
                      <Film className="h-8 w-8 text-purple-300/60" />
                    </div>
                  )}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="rounded-full bg-white/90 p-2.5 text-black">
                      <Play className="h-4 w-4 fill-black" />
                    </div>
                  </div>
                  {v.durationSec > 0 && (
                    <span className="absolute bottom-2 end-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-mono text-white">
                      {formatDuration(v.durationSec)}
                    </span>
                  )}
                  {resumePct > 2 && (
                    <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
                      <div className="h-full bg-sky-400" style={{ width: `${resumePct}%` }} />
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <p className="truncate text-xs font-semibold text-white">{v.title}</p>
                  <p className="text-[11px] text-white/50 mt-0.5">
                    {v.extension.toUpperCase()} · {v.sizeBytes > 0 ? formatBytes(v.sizeBytes) : "Stream"}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ImagesView() {
  const {
    media,
    playback,
    resolvedUrls,
    resolveMediaUrl,
    setLightboxMediaId,
    toggleFavorite,
    setImportModalOpen,
  } = useMediaStore();

  const isAr = playback.language === "ar";
  const [viewMode, setViewMode] = useState<"timemachine" | "grid" | "masonry">("timemachine");
  const images = useMemo(() => media.filter((m) => !m.isTrashed && m.category === "image"), [media]);

  // Pre-resolve OPFS/local image URLs for gallery display
  useEffect(() => {
    for (const img of images.slice(0, 40)) {
      if (img.storageMode !== "vault" && !img.coverUrl && !resolvedUrls[img.id]) {
        void resolveMediaUrl(img);
      }
    }
  }, [images, resolvedUrls, resolveMediaUrl]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{isAr ? "معرض الصور" : "Images Gallery"}</h1>
          <p className="text-xs text-white/50">
            {images.length} {isAr ? "صورة · عرض Time Machine اللانهائي ثلاثي الأبعاد + EXIF + فلاتر" : "photos · 3D Time Machine infinite stack + EXIF + filters"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-white/10 bg-[#1c1c1e] p-1">
            {[
              { id: "timemachine" as const, icon: Layers, label: "Time Machine" },
              { id: "grid" as const, icon: Grid2X2, label: isAr ? "شبكة" : "Grid" },
              { id: "masonry" as const, icon: LayoutGrid, label: isAr ? "فسيفساء" : "Masonry" },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    viewMode === m.id ? "bg-white text-black" : "text-white/70 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-black"
          >
            <Upload className="h-3.5 w-3.5" />
            {isAr ? "استيراد صور" : "Import Photos"}
          </button>
        </div>
      </div>

      {images.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/12 bg-[#1a1a1c] py-20 text-center space-y-3">
          <ImageIcon className="h-10 w-10 text-white/25 mx-auto" />
          <p className="text-sm text-white/80">
            {isAr ? "استورد صورك لعرضها بواجهة Time Machine ثلاثية الأبعاد اللانهائية" : "Import photos to experience the 3D Time Machine stack"}
          </p>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
          >
            {isAr ? "إضافة صور" : "Add Photos"}
          </button>
        </div>
      ) : viewMode === "timemachine" ? (
        <TimeMachine
          items={images}
          resolvedUrls={resolvedUrls}
          onOpenLightbox={(item) => setLightboxMediaId(item.id)}
          onToggleFavorite={(item) => void toggleFavorite(item)}
          lang={playback.language}
        />
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {images.map((img) => {
            const src = resolvedUrls[img.id] || img.coverUrl || "";
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setLightboxMediaId(img.id)}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-white/10 bg-black"
              >
                {src && (
                  <img
                    src={src}
                    alt={img.title}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2.5 text-start opacity-0 group-hover:opacity-100 transition-opacity">
                  <p className="truncate text-xs font-medium text-white">{img.title}</p>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="columns-2 sm:columns-3 lg:columns-4 gap-3 space-y-3">
          {images.map((img) => {
            const src = resolvedUrls[img.id] || img.coverUrl || "";
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setLightboxMediaId(img.id)}
                className="group relative block w-full overflow-hidden rounded-2xl border border-white/10 bg-black break-inside-avoid"
              >
                {src && <img src={src} alt={img.title} className="w-full h-auto object-cover" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DocumentsView() {
  const { media, playback, updatePlayback, setImportModalOpen } = useMediaStore();
  const isAr = playback.language === "ar";
  const docs = useMemo(() => media.filter((m) => !m.isTrashed && m.category === "document"), [media]);
  const activeDoc = docs.find((d) => d.id === playback.activeDocId) || docs[0] || null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{isAr ? "المستندات والكتب والأكواد" : "Documents & Office Suite"}</h1>
          <p className="text-xs text-white/50">
            PDF (PDF.js) · Word DOCX (Mammoth) · Excel/CSV (SheetJS) · Markdown · JSON · Code (Highlight.js)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setImportModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
        >
          <Upload className="h-3.5 w-3.5" />
          {isAr ? "استيراد مستند" : "Import Document"}
        </button>
      </div>

      {docs.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/12 bg-[#1a1a1c] py-16 text-center space-y-3">
          <FileText className="h-10 w-10 text-white/25 mx-auto" />
          <p className="text-sm text-white/80">{isAr ? "لا توجد مستندات بعد" : "No documents yet"}</p>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
          >
            {isAr ? "إضافة PDF أو Word أو Excel أو نص" : "Add PDF, DOCX, XLSX or Text"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-4 items-start">
          <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2 space-y-1 max-h-[68vh] overflow-y-auto scrollbar-thin">
            {docs.map((d) => {
              const isCurr = activeDoc?.id === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => updatePlayback({ activeDocId: d.id }, true)}
                  className={`flex w-full items-center gap-2.5 rounded-xl p-2.5 text-start transition-colors ${
                    isCurr ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span className="shrink-0 rounded-md bg-amber-500/15 px-1.5 py-1 text-[9.5px] font-mono uppercase text-amber-300">
                    {d.extension || "DOC"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{d.title}</p>
                    <p className="text-[10px] text-white/45">{formatBytes(d.sizeBytes)}</p>
                  </div>
                </button>
              );
            })}
          </div>
          {activeDoc && <DocumentViewer doc={activeDoc} />}
        </div>
      )}
    </div>
  );
}

export function FavoritesHistoryView() {
  const { media, history, playback } = useMediaStore();
  const isAr = playback.language === "ar";
  const [sub, setSub] = useState<"fav" | "history">("fav");

  const favs = useMemo(() => media.filter((m) => !m.isTrashed && m.isFavorite), [media]);
  const byId = useMemo(() => new Map(media.filter((m) => !m.isTrashed).map((m) => [m.id, m])), [media]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-white">{isAr ? "المفضلة وسجل التشغيل" : "Favorites & History"}</h1>
        <div className="flex items-center rounded-full border border-white/10 bg-[#1c1c1e] p-1">
          <button
            type="button"
            onClick={() => setSub("fav")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium ${
              sub === "fav" ? "bg-white text-black" : "text-white/70"
            }`}
          >
            <Star className="h-3.5 w-3.5" />
            {isAr ? `المفضلة (${favs.length})` : `Favorites (${favs.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSub("history")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium ${
              sub === "history" ? "bg-white text-black" : "text-white/70"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            {isAr ? `السجل (${history.length})` : `History (${history.length})`}
          </button>
        </div>
      </div>

      {sub === "fav" ? (
        favs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-[#1a1a1c] py-14 text-center text-xs text-white/50">
            {isAr ? "اضغط على أيقونة النجمة بجانب أي ملف لإضافته للمفضلة." : "Star any file to keep it in your Favorites."}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2">
            {favs.map((m, i) => (
              <MediaItemRow key={m.id} item={m} index={i} />
            ))}
          </div>
        )
      ) : history.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-[#1a1a1c] py-14 text-center text-xs text-white/50">
          {isAr ? "سجل التشغيل فارغ حالياً." : "No playback history yet."}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2 space-y-1">
          {history.map((h) => {
            const item = byId.get(h.mediaFileId);
            if (!item) return null;
            return (
              <div key={h.id} className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <MediaItemRow item={item} />
                </div>
                <span className="hidden lg:inline text-[10px] text-white/40 shrink-0 pe-3">
                  {formatShortDate(h.playedAt, playback.language)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function StorageSettingsView() {
  const {
    media,
    linkedDirectories,
    vaultUsage,
    playback,
    updatePlayback,
    linkDeviceFolder,
    runLibraryAction,
    duplicateGroups,
    deleteMedia,
  } = useMediaStore();

  const isAr = playback.language === "ar";
  const [est, setEst] = useState<StorageEstimateInfo | null>(null);

  const refreshEstimate = async () => {
    const info = await getStorageEstimateInfo();
    setEst(info);
  };

  useEffect(() => {
    void refreshEstimate();
  }, [media.length]);

  const byId = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">
            {isAr ? "التخزين الدائم (OPFS + Vault) وصلاحيات الملفات" : "Persistent Storage (OPFS + Vault) & Access"}
          </h1>
          <p className="text-xs text-white/50">
            {isAr
              ? "بدون IndexedDB أو كوكيز — تخزين سريع وآمن وثابت مع قراءة مجلدات جهازك مباشرة في مكانها"
              : "Zero IndexedDB & zero cookies — fast persistent OPFS, PostgreSQL Vault & direct local folder access"}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            const ok = await requestPersistentStorage();
            await refreshEstimate();
            if (ok) {
              toast.success(isAr ? "تم تفعيل صلاحية التخزين الدائم بنجاح!" : "Persistent storage granted!");
            } else {
              toast.info(
                isAr
                  ? "التخزين الدائم يعتمد على سياسة المتصفح، وملفاتك محفوظة أيضاً بأمان في الخزنة وقاعدة البيانات."
                  : "Browser handles persistence policy; Vault & PostgreSQL always persist your files."
              );
            }
          }}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
            est?.persisted
              ? "border border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
              : "bg-white text-black hover:bg-white/90"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          {est?.persisted
            ? isAr ? "التخزين الدائم مفعّل ✓" : "Persistent Storage Active ✓"
            : isAr ? "طلب صلاحية التخزين الدائم" : "Enable Persistent Storage"}
        </button>
      </div>

      {/* 3 Storage Tiers Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
              <Database className="h-4 w-4" />
              {isAr ? "الخزنة الدائمة (Vault + PG)" : "Vault + PostgreSQL"}
            </span>
            <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] text-sky-300">
              {isAr ? "دائم 100%" : "Always On"}
            </span>
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{formatBytes(vaultUsage.totalBytes)}</p>
          <p className="text-[11px] text-white/55">
            {vaultUsage.fileCount} {isAr ? "ملف · أغلفة:" : "files · covers:"} {formatBytes(vaultUsage.coverBytes)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
              <HardDrive className="h-4 w-4" />
              OPFS Native Storage
            </span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
              {est?.opfsSupported ? (isAr ? "مدعوم" : "Supported") : "N/A"}
            </span>
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{formatBytes(est?.opfsTotalBytes || 0)}</p>
          <p className="text-[11px] text-white/55">
            {est?.opfsFileCount || 0} {isAr ? "ملف محلي · الحصة:" : "files · quota:"}{" "}
            {est?.quotaBytes ? formatBytes(est.quotaBytes) : "—"}
          </p>
          {(est?.opfsFileCount || 0) > 0 && (
            <button
              type="button"
              onClick={async () => {
                await clearAllOpfsFiles();
                await refreshEstimate();
                toast.info(isAr ? "تم تفريغ ذاكرة OPFS" : "Cleared OPFS files");
              }}
              className="text-[11px] text-red-400 hover:underline"
            >
              {isAr ? "تفريغ ملفات OPFS" : "Clear OPFS"}
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-purple-300 flex items-center gap-1.5">
              <FolderOpen className="h-4 w-4" />
              {isAr ? "مجلدات الجهاز المرتبطة" : "In-Place Device Folders"}
            </span>
            <span className="text-[10px] text-white/50">File System API</span>
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">{linkedDirectories.length}</p>
          <button
            type="button"
            onClick={() => void linkDeviceFolder()}
            className="text-[11px] text-emerald-300 hover:underline"
          >
            + {isAr ? "ربط مجلد جديد بدون نسخ" : "Link new folder without copying"}
          </button>
        </div>
      </div>

      {/* Linked Directories List */}
      {linkedDirectories.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">
            {isAr ? "المجلدات المربوطة مباشرة من جهازك" : "Linked Local Device Directories"}
          </h3>
          <div className="space-y-2">
            {linkedDirectories.map((d) => {
              const active = isDirectoryHandleActive(d.id);
              return (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/30 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{d.name}</p>
                    <p className="text-[11px] text-white/50">
                      {d.fileCount} {isAr ? "ملف" : "files"} ·{" "}
                      <span className={active ? "text-emerald-400" : "text-amber-300"}>
                        {active
                          ? isAr ? "متصل الآن (قراءة مباشرة)" : "Connected live"
                          : isAr ? "يحتاج تأكيد الإذن لهذه الجلسة" : "Click to reconnect handle"}
                      </span>
                    </p>
                  </div>
                  {!active && (
                    <button
                      type="button"
                      onClick={() => void linkDeviceFolder(d.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {isAr ? "إعادة ربط المجلد" : "Reconnect"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Smart Maintenance & Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-400" />
            {isAr ? "أدوات التنظيم والفحص الذكي" : "Smart Library Tools"}
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void runLibraryAction("organize_by_type")}
              className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15"
            >
              {isAr ? "ترتيب تلقائي حسب النوع" : "Auto-sort by Type"}
            </button>
            <button
              type="button"
              onClick={() => void runLibraryAction("organize_by_artist")}
              className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15"
            >
              {isAr ? "ترتيب الأغاني حسب الفنان" : "Group Music by Artist"}
            </button>
            <button
              type="button"
              onClick={() => void runLibraryAction("find_duplicates")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
            >
              <CopyCheck className="h-3.5 w-3.5" />
              {isAr ? "فحص الملفات المكررة" : "Find Duplicates"}
            </button>
          </div>
          {duplicateGroups.length > 0 && (
            <div className="space-y-2 pt-2">
              {duplicateGroups.map((group, gi) => (
                <div key={gi} className="rounded-xl border border-amber-400/25 bg-black/30 p-2.5 text-xs space-y-1">
                  {group.map((id, idx) => {
                    const m = byId.get(id);
                    if (!m) return null;
                    return (
                      <div key={id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-white/80">
                          {m.title} ({formatBytes(m.sizeBytes)})
                        </span>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => void deleteMedia(id, false)}
                            className="text-[11px] text-red-400 hover:underline shrink-0"
                          >
                            {isAr ? "حذف النسخة" : "Trash copy"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">{isAr ? "تفضيلات التطبيق" : "App Preferences"}</h3>
          <div className="flex items-center justify-between text-xs py-1">
            <span className="text-white/75">{isAr ? "إيماءات السحب (الصوت / الإضاءة / التقديم)" : "Swipe gestures (Volume/Brightness/Seek)"}</span>
            <button
              type="button"
              onClick={() => updatePlayback({ gesturesEnabled: !playback.gesturesEnabled }, true)}
              className={`rounded-full px-3 py-1 font-medium ${
                playback.gesturesEnabled ? "bg-emerald-500/25 text-emerald-200" : "bg-white/10 text-white/55"
              }`}
            >
              {playback.gesturesEnabled ? (isAr ? "مفعّل" : "ON") : (isAr ? "متوقف" : "OFF")}
            </button>
          </div>
          <div className="flex items-center justify-between text-xs py-1">
            <span className="text-white/75">{isAr ? "إضاءة الحواف التفاعلية (Galaxy Edge)" : "Galaxy Edge Lighting"}</span>
            <button
              type="button"
              onClick={() => updatePlayback({ edgeLighting: !playback.edgeLighting }, true)}
              className={`rounded-full px-3 py-1 font-medium ${
                playback.edgeLighting ? "bg-sky-500/25 text-sky-200" : "bg-white/10 text-white/55"
              }`}
            >
              {playback.edgeLighting ? (isAr ? "مفعّل" : "ON") : (isAr ? "متوقف" : "OFF")}
            </button>
          </div>
          <div className="flex items-center justify-between text-xs py-1">
            <span className="text-white/75">{isAr ? "لغة الواجهة والاتجاه" : "Interface Language"}</span>
            <button
              type="button"
              onClick={() => updatePlayback({ language: isAr ? "en" : "ar" }, true)}
              className="rounded-full bg-white/10 px-3 py-1 text-white hover:bg-white/20"
            >
              {isAr ? "العربية (RTL) → EN" : "English (LTR) → AR"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TrashView() {
  const { media, restoreMedia, deleteMedia, emptyTrash, playback } = useMediaStore();
  const isAr = playback.language === "ar";
  const trashed = useMemo(() => media.filter((m) => m.isTrashed), [media]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{isAr ? "سلة المحذوفات" : "Trash"}</h1>
          <p className="text-xs text-white/50">
            {trashed.length} {isAr ? "ملف محذوف — يمكنك استرجاعه أو حذفه نهائياً" : "trashed files — restore or delete permanently"}
          </p>
        </div>
        {trashed.length > 0 && (
          <button
            type="button"
            onClick={() => void emptyTrash()}
            className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 border border-red-500/30 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/30"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {isAr ? "إفراغ السلة نهائياً" : "Empty Trash"}
          </button>
        )}
      </div>

      {trashed.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-[#1a1a1c] py-16 text-center text-xs text-white/50">
          {isAr ? "سلة المحذوفات فارغة تماماً." : "Trash is empty."}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] divide-y divide-white/5">
          {trashed.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 p-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">{m.title}</p>
                <p className="text-xs text-white/45">
                  {m.extension.toUpperCase()} · {formatBytes(m.sizeBytes)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void restoreMedia(m.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isAr ? "استرجاع" : "Restore"}
                </button>
                <button
                  type="button"
                  onClick={() => void deleteMedia(m.id, true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isAr ? "حذف نهائي" : "Delete"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
