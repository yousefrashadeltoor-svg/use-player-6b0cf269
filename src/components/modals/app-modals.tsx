"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Command } from "cmdk";
import {
  Clock,
  Database,
  FolderOpen,
  HardDrive,
  ImagePlus,
  Link2,
  Search,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { isOpfsSupported } from "@/lib/opfs-storage";
import { isFileSystemAccessSupported } from "@/lib/local-fs";
import { formatDuration } from "@/lib/utils";
import { CategoryIcon } from "@/components/shared/media-item-row";
import { ImportCenter, ImportProgressWindow } from "./import-center";

export function AppModals() {
  return (
    <>
      <ImportCenter />
      <ImportProgressWindow />
      <EditMediaModal />
      <SleepTimerModal />
      <CommandPaletteModal />
    </>
  );
}

function EditMediaModal() {
  const { editingMedia, setEditingMedia, updateMedia, uploadMediaCover, folders, media, playback } = useMediaStore();
  const isAr = playback.language === "ar";
  const coverRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [album, setAlbum] = useState("");
  const [genre, setGenre] = useState("");
  const [year, setYear] = useState("");
  const [folderId, setFolderId] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!editingMedia) return;
    setTitle(editingMedia.title);
    setArtist(editingMedia.artist || "");
    setAlbum(editingMedia.album || "");
    setGenre(editingMedia.genre || "");
    setYear(editingMedia.year ? String(editingMedia.year) : "");
    setFolderId(editingMedia.folderId || "");
    setTagsText(editingMedia.tags.join(", "));
    setCoverPreview(editingMedia.coverUrl);
  }, [editingMedia]);

  if (!editingMedia) return null;

  const libraryImages = media
    .filter((m) => !m.isTrashed && m.category === "image" && m.coverUrl && m.id !== editingMedia.id)
    .slice(0, 6);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[125] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => setEditingMedia(null)}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-3xl border border-white/15 bg-[#191919] p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">
            {isAr ? "تعديل الملف والغلاف والبيانات" : "Edit File Metadata & Cover"}
          </h3>
          <button type="button" onClick={() => setEditingMedia(null)} className="text-white/60 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cover picker */}
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#242424] flex items-center justify-center">
            {coverPreview ? (
              <img src={coverPreview} alt="" className="h-full w-full object-cover" />
            ) : (
              <CategoryIcon category={editingMedia.category} className="h-7 w-7" />
            )}
          </div>
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => coverRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20"
              >
                <ImagePlus className="h-3.5 w-3.5 text-sky-400" />
                {isAr ? "رفع غلاف جديد" : "Upload cover"}
              </button>
              {coverPreview && (
                <button
                  type="button"
                  onClick={() => setCoverPreview(null)}
                  className="rounded-xl bg-red-500/15 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/25"
                >
                  {isAr ? "إزالة الغلاف" : "Remove"}
                </button>
              )}
            </div>
            {libraryImages.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {libraryImages.map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setCoverPreview(img.coverUrl)}
                    className="h-8 w-8 shrink-0 overflow-hidden rounded-md border border-white/15 hover:border-sky-400"
                    title={img.title}
                  >
                    <img src={img.coverUrl!} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <input
            ref={coverRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                const url = await uploadMediaCover(editingMedia.id, f);
                if (url) setCoverPreview(url);
              }
              e.target.value = "";
            }}
          />
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const parsedYear = year.trim() ? parseInt(year.trim(), 10) : null;
            const tags = tagsText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
            await updateMedia(editingMedia.id, {
              title: title.trim() || editingMedia.title,
              artist: artist.trim(),
              album: album.trim(),
              genre: genre.trim(),
              year: parsedYear && !Number.isNaN(parsedYear) ? parsedYear : null,
              folderId: folderId || null,
              tags,
              coverUrl: coverPreview,
            });
            setEditingMedia(null);
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-[11px] text-white/60 mb-1">{isAr ? "الاسم / العنوان" : "Title"}</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-white/60 mb-1">{isAr ? "الفنان" : "Artist"}</label>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">{isAr ? "الألبوم" : "Album"}</label>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">{isAr ? "النوع / التصنيف" : "Genre"}</label>
              <input
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">{isAr ? "السنة" : "Year"}</label>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2026"
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-white/60 mb-1">{isAr ? "المجلد" : "Folder"}</label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#222] px-3 py-2 text-xs text-white focus:outline-none"
              >
                <option value="">—</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">{isAr ? "الوسوم (بفاصلة)" : "Tags (comma-separated)"}</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingMedia(null)}
              className="rounded-xl bg-white/10 px-4 py-2 text-xs text-white/80 hover:bg-white/15"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-white/90"
            >
              {isAr ? "حفظ التغييرات" : "Save Changes"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

function SleepTimerModal() {
  const { sleepTimerModalOpen, setSleepTimerModalOpen, playback, setSleepTimer } = useMediaStore();
  const isAr = playback.language === "ar";
  const [customMin, setCustomMin] = useState("25");
  const [remSec, setRemSec] = useState(0);

  useEffect(() => {
    if (!sleepTimerModalOpen || playback.sleepTimerMode !== "duration" || !playback.sleepTimerEndsAt) {
      setRemSec(0);
      return;
    }
    const tick = () => {
      setRemSec(Math.max(0, Math.ceil((playback.sleepTimerEndsAt! - Date.now()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sleepTimerModalOpen, playback.sleepTimerMode, playback.sleepTimerEndsAt]);

  if (!sleepTimerModalOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[125] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => setSleepTimerModalOpen(false)}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#191919] p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-400" />
            {isAr ? "مؤقت النوم والتشغيل الدائم" : "Persistent Sleep Timer"}
          </h3>
          <button type="button" onClick={() => setSleepTimerModalOpen(false)} className="text-white/60 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[11px] text-white/55 leading-relaxed">
          {isAr
            ? "يُحفظ موعد انتهاء المؤقت الدقيق في قاعدة البيانات (UTC)، فيظل ثابتاً وفعالاً حتى لو أغلقت المتصفح أو أعدت تشغيل الجهاز."
            : "Saved as an exact UTC timestamp in PostgreSQL so it stays active even if you close the browser or restart."}
        </p>

        {playback.sleepTimerMode !== "none" && (
          <div className="flex items-center justify-between rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs">
            <span className="text-amber-200 font-medium">
              {playback.sleepTimerMode === "end_of_track"
                ? isAr ? "يتوقف بنهاية المقطع الحالي" : "Stops at end of track"
                : `${isAr ? "المتبقي:" : "Remaining:"} ${formatDuration(remSec)}`}
            </span>
            <button
              type="button"
              onClick={() => {
                setSleepTimer("none");
                setSleepTimerModalOpen(false);
              }}
              className="text-red-300 hover:text-red-200 font-semibold"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {[5, 15, 30, 45, 60, 90].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setSleepTimer("duration", m);
                setSleepTimerModalOpen(false);
              }}
              className="rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-semibold text-white hover:bg-white hover:text-black transition-colors"
            >
              {m} {isAr ? "دقيقة" : "min"}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setSleepTimer("end_of_track");
            setSleepTimerModalOpen(false);
          }}
          className="w-full rounded-xl border border-white/12 bg-white/[0.04] py-2 text-xs text-white/85 hover:bg-white/10"
        >
          {isAr ? "إيقاف عند نهاية المقطع الحالي" : "Stop at end of current track"}
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = Math.max(1, Math.min(720, parseInt(customMin, 10) || 20));
            setSleepTimer("duration", n);
            setSleepTimerModalOpen(false);
          }}
          className="flex gap-2"
        >
          <input
            type="number"
            min={1}
            max={720}
            value={customMin}
            onChange={(e) => setCustomMin(e.target.value)}
            placeholder={isAr ? "دقائق مخصصة" : "Custom min"}
            className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-black hover:bg-amber-300"
          >
            {isAr ? "تفعيل" : "Start"}
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
}

function CommandPaletteModal() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    media,
    folders,
    openMedia,
    setActiveTab,
    setSelectedFolderId,
    sendAiMessage,
    playback,
  } = useMediaStore();

  const [query, setQuery] = useState("");
  const isAr = playback.language === "ar";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen(!useMediaStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setCommandPaletteOpen]);

  const activeMedia = useMemo(() => media.filter((m) => !m.isTrashed).slice(0, 80), [media]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[140] flex items-start justify-center bg-black/70 pt-[12vh] p-4 backdrop-blur-sm"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <Command
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#191919]/95 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 text-white/50 shrink-0" />
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={
              isAr
                ? "ابحث عن أي ملف أو مجلد، أو اكتب أمراً لـ Polar.ai..."
                : "Search files, folders, or type a Polar.ai command..."
            }
            className="w-full bg-transparent text-sm text-white placeholder:text-white/45 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(false)}
            className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-white/60"
          >
            ESC
          </button>
        </div>

        <Command.List className="max-h-[55vh] overflow-y-auto scrollbar-thin p-2 space-y-1">
          {query.trim().length > 0 && (
            <Command.Item
              value={`polar-ai-${query}`}
              onSelect={() => {
                const q = query.trim();
                setQuery("");
                setCommandPaletteOpen(false);
                setActiveTab("ai");
                void sendAiMessage(q);
              }}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-sky-500/15 px-3 py-2.5 text-xs text-sky-200 aria-selected:bg-sky-500/25"
            >
              <Sparkles className="h-4 w-4 text-sky-400 shrink-0" />
              <span className="truncate">
                {isAr ? `تنفيذ عبر Polar.ai: «${query}»` : `Ask Polar.ai: "${query}"`}
              </span>
            </Command.Item>
          )}

          <Command.Group heading={isAr ? "المجلدات" : "Folders"} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:text-white/40">
            {folders.map((f) => (
              <Command.Item
                key={f.id}
                value={`${f.name} folder`}
                onSelect={() => {
                  setSelectedFolderId(f.id);
                  setActiveTab("folders");
                  setCommandPaletteOpen(false);
                }}
                className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs text-white/85 aria-selected:bg-white/10"
              >
                <span className="flex items-center gap-2 truncate">
                  <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
                  {f.name}
                </span>
                <span className="text-[11px] text-white/45 tabular-nums">{f.fileCount}</span>
              </Command.Item>
            ))}
          </Command.Group>

          {activeMedia.length > 0 && (
            <Command.Group heading={isAr ? "الملفات" : "Files"} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:text-white/40">
              {activeMedia.map((m) => (
                <Command.Item
                  key={m.id}
                  value={`${m.title} ${m.artist} ${m.album} ${m.extension}`}
                  onSelect={() => {
                    void openMedia(m);
                    setCommandPaletteOpen(false);
                  }}
                  className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs text-white/85 aria-selected:bg-white/10"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon category={m.category} className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{m.title}</span>
                  </span>
                  <span className="text-[10px] font-mono uppercase text-white/40">{m.extension}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </div>
  );
}
