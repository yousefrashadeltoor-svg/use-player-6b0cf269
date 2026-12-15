"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ArrowRight,
  Disc3,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Music2,
  Play,
  Plus,
  Shuffle,
  Sparkles,
  Upload,
  UserRound,
} from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { FolderCard3D } from "@/components/folders-ui/folder-card-3d";
import { NewFolderSlot } from "@/components/folders-ui/new-folder-slot";
import { MediaItemRow } from "@/components/shared/media-item-row";
import { formatBytes, formatDuration } from "@/lib/utils";
import { SnowflakeIcon } from "@/components/icons/snowflake-icon";

export function HomeView() {
  const {
    media,
    folders,
    playback,
    aiStats,
    setActiveTab,
    setSelectedFolderId,
    setImportModalOpen,
    linkDeviceFolder,
    sendAiMessage,
    playAudio,
  } = useMediaStore();

  const isAr = playback.language === "ar";
  const [quickPrompt, setQuickPrompt] = useState("");

  const activeMedia = useMemo(() => media.filter((m) => !m.isTrashed), [media]);
  const counts = useMemo(() => {
    const audio = activeMedia.filter((m) => m.category === "audio").length;
    const video = activeMedia.filter((m) => m.category === "video").length;
    const image = activeMedia.filter((m) => m.category === "image").length;
    const doc = activeMedia.filter((m) => m.category === "document").length;
    const bytes = activeMedia.reduce((a, b) => a + b.sizeBytes, 0);
    return { audio, video, image, doc, total: activeMedia.length, bytes };
  }, [activeMedia]);

  const recentItems = useMemo(() => activeMedia.slice(0, 8), [activeMedia]);
  const topFolders = useMemo(() => folders.filter((f) => !f.parentId).slice(0, 4), [folders]);

  return (
    <div className="space-y-8">
      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#1f1f24] via-[#19191c] to-[#121821] p-6 sm:p-8">
        <div className="pointer-events-none absolute -top-24 -end-24 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2.5 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-3 py-1 text-[11px] text-white/75">
              <SnowflakeIcon className="h-3.5 w-3.5 text-sky-400" />
              <span>
                {isAr
                  ? `MusicBox OS · Polar.ai محلي (${aiStats ? `${aiStats.sizeMB} MB · ${aiStats.totalCommands.toLocaleString()} أمر` : "جاهز"})`
                  : `MusicBox OS · Local Polar.ai (${aiStats ? `${aiStats.sizeMB} MB` : "Ready"})`}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {isAr ? `مرحباً ${playback.userName}، مكتبتك الذكية جاهزة` : `Welcome ${playback.userName}, your media studio is ready`}
            </h1>
            <p className="text-xs sm:text-sm text-white/60 leading-relaxed">
              {isAr
                ? "شغّل وأدر موسيقاك وفيديوهاتك وصورك ومستنداتك (PDF, Word, Excel, Code) مع تخزين OPFS الدائم، أو اربط مجلدات جهازك للقراءة في مكانها بدون نسخ."
                : "Play and organize your music, videos, images, and documents (PDF, DOCX, XLSX, Code) with persistent OPFS storage or direct in-place folder access."}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-white/90 transition-transform active:scale-95"
              >
                <Upload className="h-3.5 w-3.5" />
                {isAr ? "استيراد ملفات" : "Import Files"}
              </button>
              <button
                type="button"
                onClick={() => void linkDeviceFolder()}
                className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {isAr ? "ربط مجلد من الجهاز" : "Link Device Folder"}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("player")}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white/90 hover:bg-white/10"
              >
                <Play className="h-3.5 w-3.5" />
                {isAr ? "فتح المشغل الزجاجي" : "Open MusicBox"}
              </button>
            </div>
          </div>

          {/* Quick Local AI Command Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickPrompt.trim()) return;
              const msg = quickPrompt.trim();
              setQuickPrompt("");
              setActiveTab("ai");
              void sendAiMessage(msg);
            }}
            className="w-full lg:w-[340px] rounded-2xl border border-white/12 bg-black/35 p-4 backdrop-blur-md space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                {isAr ? "أمر سريع لـ Polar.ai" : "Quick Polar.ai Command"}
              </span>
              <span className="text-[10px] font-mono text-white/45">Ctrl+K</span>
            </div>
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder={isAr ? "مثال: مؤقت نوم 30 دقيقة، أو رتب الملفات..." : "e.g. sleep timer 30 min..."}
              className="w-full rounded-full border border-white/12 bg-white/8 px-3.5 py-2 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-sky-400"
            />
            <div className="flex flex-wrap gap-1.5">
              {(isAr ? ["إحصائيات المكتبة", "رتب الملفات", "مساعدة"] : ["Stats", "Organize files", "Help"]).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setActiveTab("ai");
                    void sendAiMessage(chip);
                  }}
                  className="rounded-full bg-white/8 px-2.5 py-1 text-[10px] text-white/75 hover:bg-white/15 hover:text-white"
                >
                  {chip}
                </button>
              ))}
            </div>
          </form>
        </div>
      </div>

      {/* Quick Category Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: isAr ? "الموسيقى" : "Music", count: counts.audio, icon: Music2, color: "text-sky-400", bg: "bg-sky-500/10", tab: "songs" as const },
          { label: isAr ? "الفيديوهات" : "Videos", count: counts.video, icon: Film, color: "text-purple-400", bg: "bg-purple-500/10", tab: "videos" as const },
          { label: isAr ? "الصور" : "Images", count: counts.image, icon: ImageIcon, color: "text-emerald-400", bg: "bg-emerald-500/10", tab: "images" as const },
          { label: isAr ? "المستندات" : "Documents", count: counts.doc, icon: FileText, color: "text-amber-400", bg: "bg-amber-500/10", tab: "documents" as const },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <motion.button
              key={card.tab}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveTab(card.tab)}
              className="flex items-center gap-3.5 rounded-2xl border border-white/8 bg-[#1c1c1e] p-4 text-start hover:border-white/20 transition-colors"
            >
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.bg}`}>
                <Icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div className="min-w-0">
                <p className="text-xl font-bold text-white tabular-nums">{card.count}</p>
                <p className="text-xs text-white/55 truncate">{card.label}</p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* 3D Folders Shelf (literal Folders UI cards) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">{isAr ? "المجلدات الرئيسية" : "Main Folders"}</h2>
          <button
            type="button"
            onClick={() => {
              setSelectedFolderId(null);
              setActiveTab("folders");
            }}
            className="text-xs text-sky-400 hover:text-sky-300"
          >
            {isAr ? "عرض كل المجلدات" : "View all folders"}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-7">
          {topFolders.map((folder) => (
            <FolderCard3D
              key={folder.id}
              id={folder.id}
              title={folder.name}
              count={folder.fileCount}
              countLabel={isAr ? "ملف" : "files"}
              images={folder.previewImages}
              updatedAt={folder.updatedAt}
              lang={playback.language}
              categoryHint={folder.categoryHint}
              color={folder.color}
              isSystem={folder.isSystem}
              badge={folder.sourceType === "local-handle" ? (isAr ? "مباشر" : "Local") : null}
              onClick={() => {
                setSelectedFolderId(folder.id);
                setActiveTab("folders");
              }}
              onImport={() => {
                setSelectedFolderId(folder.id);
                setImportModalOpen(true);
              }}
            />
          ))}
        </div>
      </section>

      {/* Recently Added / Clean Empty Prompt */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">{isAr ? "أحدث ملفاتك" : "Recent Files"}</h2>
          <span className="text-xs text-white/45 font-mono">{formatBytes(counts.bytes)}</span>
        </div>
        {recentItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/12 bg-[#1a1a1c] p-8 text-center space-y-2">
            <p className="text-sm font-medium text-white/80">
              {isAr ? "تم حذف جميع البيانات التجريبية — المكتبة جاهزة لملفاتك الخاصة" : "Clean workspace ready for your own files"}
            </p>
            <p className="text-xs text-white/50">
              {isAr
                ? "بمجرد استيراد أو ربط أي ملف، ستظهر صوره وأغلفته تلقائياً داخل المجلدات ثلاثية الأبعاد والمشغل ومعرض الصور."
                : "As soon as you import or link files, their covers and thumbnails appear automatically across all 3D folders and players."}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2">
            {recentItems.map((item, i) => (
              <MediaItemRow
                key={item.id}
                item={item}
                index={i}
                onPlayOverride={
                  item.category === "audio"
                    ? () => {
                        void playAudio(item);
                        setActiveTab("player");
                      }
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function FoldersView() {
  const {
    folders,
    media,
    selectedFolderId,
    setSelectedFolderId,
    createFolder,
    renameFolder,
    deleteFolder,
    setImportModalOpen,
    linkDeviceFolder,
    playback,
  } = useMediaStore();

  const isAr = playback.language === "ar";
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const currentFolder = folders.find((f) => f.id === selectedFolderId) || null;
  const visibleFolders = useMemo(
    () => folders.filter((f) => (f.parentId ?? null) === (selectedFolderId ?? null)),
    [folders, selectedFolderId]
  );
  const folderFiles = useMemo(
    () => (selectedFolderId ? media.filter((m) => !m.isTrashed && m.folderId === selectedFolderId) : []),
    [media, selectedFolderId]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createFolder(newName.trim(), selectedFolderId);
    confetti({ particleCount: 30, spread: 48, colors: ["#ffffff", "#38bdf8", "#a3a3a3"], scalar: 0.7, ticks: 110 });
    setNewName("");
    setCreating(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {currentFolder && (
            <button
              type="button"
              onClick={() => setSelectedFolderId(currentFolder.parentId)}
              className="rounded-xl border border-white/12 bg-white/5 p-2 text-white/80 hover:bg-white/10"
            >
              {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-white tracking-tight truncate">
              {currentFolder ? currentFolder.name : isAr ? "المجلدات" : "Folders"}
            </h1>
            <p className="text-xs text-white/50">
              {currentFolder
                ? `${folderFiles.length} ${isAr ? "ملف" : "files"}`
                : isAr
                  ? "واجهة المجلدات ثلاثية الأبعاد — مرّر المؤشر لفتح المجلد ومعاينة ملفاتك"
                  : "3D interactive folders — hover to fan out your file previews"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void linkDeviceFolder()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            {isAr ? "ربط مجلد من الجهاز" : "Link Local Folder"}
          </button>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-white/90"
          >
            <Upload className="h-3.5 w-3.5" />
            {isAr ? "استيراد هنا" : "Import Files"}
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/15 bg-[#1f1f22] p-3">
          <input
            autoFocus
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={isAr ? "اسم المجلد الجديد..." : "New folder name..."}
            className="flex-1 min-w-[180px] rounded-xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
          />
          <button type="submit" className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black">
            {isAr ? "إنشاء" : "Create"}
          </button>
          <button type="button" onClick={() => setCreating(false)} className="rounded-xl bg-white/10 px-3 py-2 text-xs text-white/75">
            {isAr ? "إلغاء" : "Cancel"}
          </button>
        </form>
      )}

      {renamingId && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (renameDraft.trim()) await renameFolder(renamingId, renameDraft.trim());
            setRenamingId(null);
          }}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-sky-400/30 bg-[#1f1f22] p-3"
        >
          <input
            autoFocus
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            className="flex-1 min-w-[180px] rounded-xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs text-white focus:outline-none"
          />
          <button type="submit" className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white">
            {isAr ? "حفظ الاسم" : "Save"}
          </button>
          <button type="button" onClick={() => setRenamingId(null)} className="rounded-xl bg-white/10 px-3 py-2 text-xs text-white/75">
            {isAr ? "إلغاء" : "Cancel"}
          </button>
        </form>
      )}

      {/* Literal 3D Folders UI Grid (responsive & zoom-safe) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-7 pt-2">
        <NewFolderSlot
          title={isAr ? "مجلد جديد" : "New Folder"}
          subtitle={isAr ? "إنشاء مجلد لتنظيم ملفاتك" : "Create a new media folder"}
          hoverText={isAr ? "اضغط للإنشاء..." : "Click to create..."}
          onClick={() => setCreating(true)}
        />
        {visibleFolders.map((folder, idx) => (
          <motion.div
            key={folder.id}
            layout
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.25) }}
          >
            <FolderCard3D
              id={folder.id}
              title={folder.name}
              count={folder.fileCount}
              countLabel={isAr ? "ملف" : "files"}
              images={folder.previewImages}
              updatedAt={folder.updatedAt}
              lang={playback.language}
              categoryHint={folder.sourceType === "local-handle" ? "local-handle" : folder.categoryHint}
              color={folder.color}
              isSystem={folder.isSystem}
              badge={folder.sourceType === "local-handle" ? (isAr ? "جهازك" : "Device") : null}
              onClick={() => setSelectedFolderId(folder.id)}
              onImport={() => {
                setSelectedFolderId(folder.id);
                setImportModalOpen(true);
              }}
              onRename={() => {
                setRenamingId(folder.id);
                setRenameDraft(folder.name);
              }}
              onDelete={folder.isSystem ? undefined : () => void deleteFolder(folder.id)}
            />
          </motion.div>
        ))}
      </div>

      {/* Files inside currently opened folder */}
      {selectedFolderId && (
        <div className="space-y-3 pt-4 border-t border-white/8">
          <h2 className="text-sm font-semibold text-white/85">
            {isAr ? "الملفات داخل المجلد" : "Files in this folder"} ({folderFiles.length})
          </h2>
          {folderFiles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-[#19191b] p-8 text-center text-xs text-white/50">
              {isAr ? "هذا المجلد فارغ حالياً. اضغط «استيراد هنا» لإضافة ملفات." : "This folder is empty. Click Import Files to add media."}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2">
              {folderFiles.map((file, i) => (
                <MediaItemRow key={file.id} item={file} index={i} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SongsView() {
  const { media, playback, playAudio, setActiveTab, setImportModalOpen, toggleShuffle } = useMediaStore();
  const isAr = playback.language === "ar";
  const [sort, setSort] = useState<"recent" | "title" | "artist" | "plays" | "duration">("recent");
  const [filter, setFilter] = useState("");

  const songs = useMemo(() => {
    let list = media.filter((m) => !m.isTrashed && m.category === "audio");
    if (filter.trim()) {
      const q = filter.toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q) ||
          s.album.toLowerCase().includes(q) ||
          s.genre.toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "artist") return (a.artist || "zzz").localeCompare(b.artist || "zzz");
      if (sort === "plays") return b.playCount - a.playCount;
      if (sort === "duration") return b.durationSec - a.durationSec;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [media, sort, filter]);

  const totalDur = songs.reduce((a, s) => a + s.durationSec, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{isAr ? "جميع الأغاني والمقاطع الصوتية" : "All Songs & Audio"}</h1>
          <p className="text-xs text-white/50">
            {songs.length} {isAr ? "مقطع" : "tracks"} · {formatDuration(totalDur)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {songs.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  void playAudio(songs[0], songs.map((s) => s.id));
                  setActiveTab("player");
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-white/90"
              >
                <Play className="h-3.5 w-3.5 fill-black" />
                {isAr ? "تشغيل الكل" : "Play All"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!playback.shuffle) toggleShuffle();
                  const pick = songs[Math.floor(Math.random() * songs.length)];
                  void playAudio(pick, songs.map((s) => s.id));
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs text-white hover:bg-white/10"
              >
                <Shuffle className="h-3.5 w-3.5" />
                {isAr ? "عشوائي" : "Shuffle"}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
          >
            <Upload className="h-3.5 w-3.5" />
            {isAr ? "استيراد" : "Import"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={isAr ? "تصفية بالاسم أو الفنان أو الألبوم..." : "Filter by title, artist, album..."}
          className="flex-1 min-w-[200px] rounded-xl border border-white/10 bg-[#1c1c1e] px-3.5 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-sky-400"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          className="rounded-xl border border-white/10 bg-[#1c1c1e] px-3 py-2 text-xs text-white focus:outline-none"
        >
          <option value="recent">{isAr ? "الأحدث إضافة" : "Recently Added"}</option>
          <option value="title">{isAr ? "أبجدياً (الاسم)" : "Title A-Z"}</option>
          <option value="artist">{isAr ? "حسب الفنان" : "Artist"}</option>
          <option value="plays">{isAr ? "الأكثر تشغيلاً" : "Most Played"}</option>
          <option value="duration">{isAr ? "الأطول مدة" : "Duration"}</option>
        </select>
      </div>

      {songs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/12 bg-[#1a1a1c] py-16 text-center space-y-3">
          <Music2 className="h-10 w-10 text-white/25 mx-auto" />
          <p className="text-sm text-white/75">{isAr ? "لا توجد مقاطع صوتية بعد" : "No audio tracks yet"}</p>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
          >
            {isAr ? "استيراد موسيقى الآن" : "Import Music Now"}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2">
          {songs.map((song, i) => (
            <MediaItemRow
              key={song.id}
              item={song}
              index={i}
              onPlayOverride={() => {
                void playAudio(song, songs.map((s) => s.id));
                setActiveTab("player");
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ArtistsView() {
  const { media, selectedArtist, setSelectedArtist, playAudio, setActiveTab, playback } = useMediaStore();
  const isAr = playback.language === "ar";

  const artists = useMemo(() => {
    const map = new Map<string, typeof media>();
    for (const m of media) {
      if (m.isTrashed || m.category !== "audio") continue;
      const key = m.artist.trim() || (isAr ? "فنان غير محدد" : "Unknown Artist");
      const arr = map.get(key) || [];
      arr.push(m);
      map.set(key, arr);
    }
    return Array.from(map.entries())
      .map(([name, tracks]) => ({
        name,
        tracks,
        cover: tracks.find((t) => t.coverUrl)?.coverUrl || null,
        albums: new Set(tracks.map((t) => t.album).filter(Boolean)).size,
        duration: tracks.reduce((a, t) => a + t.durationSec, 0),
      }))
      .sort((a, b) => b.tracks.length - a.tracks.length);
  }, [media, isAr]);

  const active = artists.find((a) => a.name === selectedArtist);

  if (active) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-[#1c1c1e] p-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setSelectedArtist(null)}
              className="rounded-xl border border-white/12 bg-white/5 p-2 text-white hover:bg-white/10"
            >
              {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            </button>
            <div className="h-16 w-16 overflow-hidden rounded-full border border-white/15 bg-black/40 flex items-center justify-center">
              {active.cover ? (
                <img src={active.cover} alt={active.name} className="h-full w-full object-cover" />
              ) : (
                <UserRound className="h-7 w-7 text-white/45" />
              )}
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{active.name}</h1>
              <p className="text-xs text-white/55">
                {active.tracks.length} {isAr ? "مقطع" : "tracks"} · {active.albums} {isAr ? "ألبوم" : "albums"} ·{" "}
                {formatDuration(active.duration)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void playAudio(active.tracks[0], active.tracks.map((t) => t.id));
              setActiveTab("player");
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
          >
            <Play className="h-3.5 w-3.5 fill-black" />
            {isAr ? "تشغيل الكل" : "Play All"}
          </button>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2">
          {active.tracks.map((t, i) => (
            <MediaItemRow
              key={t.id}
              item={t}
              index={i}
              onPlayOverride={() => {
                void playAudio(t, active.tracks.map((x) => x.id));
                setActiveTab("player");
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">{isAr ? "الفنانين" : "Artists"}</h1>
        <p className="text-xs text-white/50">
          {isAr ? "يُجمّع تلقائياً من بيانات مقاطعك الصوتية المستوردة" : "Automatically grouped from your music metadata"}
        </p>
      </div>
      {artists.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/12 bg-[#1a1a1c] py-16 text-center text-xs text-white/55">
          {isAr ? "استورد مقاطع صوتية ليظهر الفنانون هنا تلقائياً." : "Import audio tracks to populate Artists."}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {artists.map((a) => (
            <motion.button
              key={a.name}
              type="button"
              whileHover={{ y: -3 }}
              onClick={() => setSelectedArtist(a.name)}
              className="group flex flex-col items-center rounded-2xl border border-white/8 bg-[#1c1c1e] p-4 text-center hover:border-white/20 transition-colors"
            >
              <div className="mb-3 h-24 w-24 overflow-hidden rounded-full border border-white/10 bg-black/40 shadow-lg flex items-center justify-center">
                {a.cover ? (
                  <img src={a.cover} alt={a.name} className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
                ) : (
                  <UserRound className="h-10 w-10 text-white/35" />
                )}
              </div>
              <p className="w-full truncate text-sm font-semibold text-white">{a.name}</p>
              <p className="text-[11px] text-white/50 mt-0.5">
                {a.tracks.length} {isAr ? "مقطع" : "tracks"}
              </p>
            </motion.button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AlbumsView() {
  const { media, selectedAlbum, setSelectedAlbum, playAudio, setActiveTab, playback } = useMediaStore();
  const isAr = playback.language === "ar";

  const albums = useMemo(() => {
    const map = new Map<string, typeof media>();
    for (const m of media) {
      if (m.isTrashed || m.category !== "audio") continue;
      const key = m.album.trim() || (isAr ? "ألبوم غير محدد" : "Unknown Album");
      const arr = map.get(key) || [];
      arr.push(m);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([name, tracks]) => ({
      name,
      tracks,
      artist: tracks.find((t) => t.artist)?.artist || (isAr ? "فنان غير محدد" : "Various"),
      year: tracks.find((t) => t.year)?.year || null,
      cover: tracks.find((t) => t.coverUrl)?.coverUrl || null,
      duration: tracks.reduce((a, t) => a + t.durationSec, 0),
    }));
  }, [media, isAr]);

  const active = albums.find((a) => a.name === selectedAlbum);

  if (active) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-[#1c1c1e] p-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setSelectedAlbum(null)}
              className="rounded-xl border border-white/12 bg-white/5 p-2 text-white hover:bg-white/10"
            >
              {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            </button>
            <div className="h-18 w-18 overflow-hidden rounded-2xl border border-white/15 bg-black/40 flex items-center justify-center">
              {active.cover ? (
                <img src={active.cover} alt={active.name} className="h-full w-full object-cover" />
              ) : (
                <Disc3 className="h-8 w-8 text-white/40" />
              )}
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{active.name}</h1>
              <p className="text-xs text-white/55">
                {active.artist} {active.year ? `· ${active.year}` : ""} · {active.tracks.length} {isAr ? "مقطع" : "tracks"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void playAudio(active.tracks[0], active.tracks.map((t) => t.id));
              setActiveTab("player");
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
          >
            <Play className="h-3.5 w-3.5 fill-black" />
            {isAr ? "تشغيل الألبوم" : "Play Album"}
          </button>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2">
          {active.tracks.map((t, i) => (
            <MediaItemRow
              key={t.id}
              item={t}
              index={i}
              onPlayOverride={() => {
                void playAudio(t, active.tracks.map((x) => x.id));
                setActiveTab("player");
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">{isAr ? "الألبومات" : "Albums"}</h1>
        <p className="text-xs text-white/50">
          {isAr ? "تنظيم تلقائي للألبومات مع الأغلفة المستخرجة من ملفاتك" : "Albums with embedded cover art extracted from your files"}
        </p>
      </div>
      {albums.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/12 bg-[#1a1a1c] py-16 text-center text-xs text-white/55">
          {isAr ? "لا توجد ألبومات بعد — استورد ملفاتك الصوتية للبدء." : "No albums yet — import your music to get started."}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {albums.map((alb) => (
            <motion.button
              key={alb.name}
              type="button"
              whileHover={{ y: -3 }}
              onClick={() => setSelectedAlbum(alb.name)}
              className="group rounded-2xl border border-white/8 bg-[#1c1c1e] p-3 text-start hover:border-white/20 transition-colors"
            >
              <div className="mb-2.5 aspect-square w-full overflow-hidden rounded-xl bg-black/40 border border-white/8 flex items-center justify-center">
                {alb.cover ? (
                  <img src={alb.cover} alt={alb.name} className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
                ) : (
                  <Disc3 className="h-10 w-10 text-white/30" />
                )}
              </div>
              <p className="truncate text-sm font-semibold text-white">{alb.name}</p>
              <p className="truncate text-[11px] text-white/55">{alb.artist}</p>
              <p className="text-[10px] text-white/40 mt-0.5">
                {alb.tracks.length} {isAr ? "مقطع" : "tracks"} {alb.year ? `· ${alb.year}` : ""}
              </p>
            </motion.button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PlaylistsView() {
  const {
    playlists,
    media,
    selectedPlaylistId,
    setSelectedPlaylistId,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    playAudio,
    setActiveTab,
    playback,
  } = useMediaStore();

  const isAr = playback.language === "ar";
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const active = playlists.find((p) => p.id === selectedPlaylistId) || null;
  const byId = useMemo(() => new Map(media.filter((m) => !m.isTrashed).map((m) => [m.id, m])), [media]);

  if (active) {
    const items = active.itemIds.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedPlaylistId(null)}
              className="rounded-xl border border-white/12 bg-white/5 p-2 text-white hover:bg-white/10"
            >
              {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            </button>
            <div>
              <h1 className="text-xl font-bold text-white">{active.name}</h1>
              <p className="text-xs text-white/50">
                {items.length} {isAr ? "عنصر" : "items"} {active.isSmart ? (isAr ? "· قائمة ذكية تلقائية" : "· Smart Playlist") : ""}
              </p>
            </div>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const firstAudio = items.find((i) => i.category === "audio") || items[0];
                void playAudio(firstAudio, items.map((i) => i.id));
                setActiveTab("player");
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
            >
              <Play className="h-3.5 w-3.5 fill-black" />
              {isAr ? "تشغيل القائمة" : "Play Playlist"}
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-[#1a1a1c] py-14 text-center text-xs text-white/50">
            {isAr ? "لا توجد عناصر داخل هذه القائمة بعد." : "No items in this playlist yet."}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/8 bg-[#1a1a1c] p-2">
            {items.map((item, i) => (
              <MediaItemRow key={item.id} item={item} index={i} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{isAr ? "قوائم التشغيل" : "Playlists"}</h1>
          <p className="text-xs text-white/50">
            {isAr ? "قوائم ذكية تلقائية وقوائم تشغيل مخصصة بتصميم المجلدات ثلاثية الأبعاد" : "Smart & custom playlists in 3D folder cards"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
        >
          <Plus className="h-3.5 w-3.5" />
          {isAr ? "قائمة جديدة" : "New Playlist"}
        </button>
      </div>

      {creating && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await createPlaylist(name.trim());
            setName("");
            setCreating(false);
          }}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/15 bg-[#1f1f22] p-3"
        >
          <input
            autoFocus
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isAr ? "اسم قائمة التشغيل..." : "Playlist name..."}
            className="flex-1 min-w-[180px] rounded-xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs text-white focus:outline-none"
          />
          <button type="submit" className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black">
            {isAr ? "إنشاء" : "Create"}
          </button>
          <button type="button" onClick={() => setCreating(false)} className="rounded-xl bg-white/10 px-3 py-2 text-xs text-white/75">
            {isAr ? "إلغاء" : "Cancel"}
          </button>
        </form>
      )}

      {renamingId && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (renameDraft.trim()) await renamePlaylist(renamingId, renameDraft.trim());
            setRenamingId(null);
          }}
          className="flex items-center gap-2 rounded-2xl border border-sky-400/30 bg-[#1f1f22] p-3"
        >
          <input
            autoFocus
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            className="flex-1 rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white"
          />
          <button type="submit" className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white">
            {isAr ? "حفظ" : "Save"}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-7">
        <NewFolderSlot
          title={isAr ? "قائمة تشغيل جديدة" : "New Playlist"}
          subtitle={isAr ? "اجمع مقاطعك المفضلة" : "Curate your favorite tracks"}
          hoverText={isAr ? "اضغط للإنشاء..." : "Click to create..."}
          onClick={() => setCreating(true)}
        />
        {playlists.map((pl) => (
          <FolderCard3D
            key={pl.id}
            id={pl.id}
            title={pl.name}
            count={pl.itemCount}
            countLabel={isAr ? "عنصر" : "items"}
            images={pl.previewImages}
            updatedAt={pl.updatedAt}
            lang={playback.language}
            categoryHint="playlist"
            color={pl.isSmart ? "#a855f7" : "#38bdf8"}
            badge={pl.isSmart ? (isAr ? "ذكية" : "Smart") : null}
            isSystem={pl.isSmart}
            onClick={() => setSelectedPlaylistId(pl.id)}
            onRename={() => {
              setRenamingId(pl.id);
              setRenameDraft(pl.name);
            }}
            onDelete={pl.isSmart ? undefined : () => void deletePlaylist(pl.id)}
          />
        ))}
      </div>
    </div>
  );
}
