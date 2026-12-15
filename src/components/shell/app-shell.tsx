"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Toaster, toast } from "sonner";
import { FolderOpen, Search, Settings, ShieldAlert, Upload, WifiOff, Wifi } from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { t } from "@/lib/i18n";
import { applyPrefsToDocument, usePrefs } from "@/lib/prefs";
import { installGlobalErrorCapture, findDiagnostic, type DiagnosticRecord } from "@/lib/diagnostics";
import { registerServiceWorker, useOfflineReadiness } from "@/lib/offline";
import { requestHandlePermission } from "@/lib/local-fs";
import { retryFailedImports } from "@/lib/importer";
import { FullpageLoader } from "@/components/folders-ui/fullpage-loader";
import { GlobalAudioEngine } from "./global-audio-engine";
import { TaskbarDock } from "./taskbar-dock";
import { AppMenu } from "./app-menu";
import { FloatingWindowsLayer } from "./floating-windows";
import { AppModals } from "@/components/modals/app-modals";
import { ImageLightbox } from "@/components/gallery/image-lightbox";
import { MusicPlayerUI } from "@/components/music-player/music-player-ui";
import { HazeHost } from "@/components/music-player/haze/haze-host";
import { PolarAiView } from "@/components/polar/polar-ai-view";
import { EqualizerStudio } from "@/components/equalizer/equalizer-studio";
import { SettingsCenter } from "@/components/settings/settings-center";
import { AlbumsView, ArtistsView, FoldersView, HomeView, PlaylistsView, SongsView } from "@/components/views/library-views";
import { DocumentsView, FavoritesHistoryView, ImagesView, StorageSettingsView, TrashView, VideosView } from "@/components/views/media-extra-views";
import type { Skin } from "@/components/music-player/haze/types";

function MusicPage() {
  const tpl = usePrefs((p) => p.musicTemplate);
  if (tpl.startsWith("haze-")) return <HazeHost skin={tpl.slice(5) as Skin} />;
  return <MusicPlayerUI />;
}

function DiagnosticToaster() {
  const { setSettingsOpen, playback } = useMediaStore();
  const isAr = playback.language === "ar";
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<DiagnosticRecord>).detail;
      if (!d || d.op === "perf") return;
      toast.custom(
        (id) => (
          <div className="w-[min(92vw,380px)] rounded-2xl border border-red-400/30 bg-[#1b1416] p-3 text-white shadow-2xl" dir={isAr ? "rtl" : "ltr"}>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
              <p className="text-xs font-bold">{isAr ? "رقم الخطأ" : "Error"} <span className="font-mono text-sm text-red-300">{d.code}</span></p>
              <span className="ms-auto font-mono text-[10px] text-white/40">{d.id}</span>
            </div>
            <p className="mt-1 text-[11px] text-white/70">{d.reasonText}</p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              <button type="button" className="rounded-full bg-white/10 px-2.5 py-1 hover:bg-white/20" onClick={() => { void navigator.clipboard?.writeText(d.code); toast.success(isAr ? "تم نسخ الرقم" : "Copied", { duration: 1200 }); }}>{isAr ? "نسخ الرقم" : "Copy"}</button>
              {d.op === "import" && <button type="button" className="rounded-full bg-white/10 px-2.5 py-1 hover:bg-white/20" onClick={() => { toast.dismiss(id); void retryFailedImports(); }}>{isAr ? "إعادة المحاولة" : "Retry"}</button>}
              <button type="button" className="rounded-full bg-white/10 px-2.5 py-1 hover:bg-white/20" onClick={() => { toast.dismiss(id); setSettingsOpen(true, "diagnostics"); }}>{isAr ? "عرض التفاصيل" : "Details"}</button>
              <button type="button" className="rounded-full bg-sky-500/80 px-2.5 py-1 font-semibold text-black hover:bg-sky-400" onClick={() => { toast.dismiss(id); window.dispatchEvent(new CustomEvent("useplayer:explain-error", { detail: { code: d.code } })); }}>{isAr ? "اشرح الخطأ" : "Explain error"}</button>
            </div>
          </div>
        ),
        { duration: 12000 }
      );
    };
    window.addEventListener("useplayer:diagnostic", on);
    return () => window.removeEventListener("useplayer:diagnostic", on);
  }, [isAr, setSettingsOpen]);
  return null;
}

export function AppShell() {
  const {
    isLoading, loadLibrary, loadAiHistory, playback, setActiveTab, setCommandPaletteOpen, setImportModalOpen, linkDeviceFolder, media,
    importFiles, selectedFolderId, setSettingsOpen, hiddenLinkedCount, hiddenLinkedIds, sendAiMessage, toggleWindow,
  } = useMediaStore();
  const prefs = usePrefs();
  const offline = useOfflineReadiness();
  const [windowDragOver, setWindowDragOver] = useState(false);
  const lang = playback.language;
  const isAr = lang === "ar";

  useEffect(() => {
    installGlobalErrorCapture();
    useMediaStore.getState().setAiThinking(usePrefs.getState().aiThinking);
    void loadLibrary(false);
    void loadAiHistory();
    registerServiceWorker();
  }, [loadLibrary, loadAiHistory]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isAr ? "rtl" : "ltr";
  }, [lang, isAr]);

  const activeCover = media.find((m) => m.id === playback.activeMediaId)?.dominantColor ?? null;
  useEffect(() => {
    applyPrefsToDocument(prefs, activeCover);
  }, [prefs.theme, prefs.palette, prefs.dynamicPalette, prefs.customMix, prefs.animations, prefs.density, prefs.fontScale, prefs.highContrast, activeCover, prefs]);

  // «اشرح الخطأ» → المساعد
  useEffect(() => {
    const on = (e: Event) => {
      const { code } = (e as CustomEvent<{ code: string }>).detail;
      toggleWindow("ai-chat", "USE PLAYER AI");
      void (async () => {
        const rec = await findDiagnostic(code);
        void sendAiMessage(isAr ? `اشرح الخطأ ${rec?.code ?? code}` : `Explain error ${rec?.code ?? code}`);
      })();
    };
    window.addEventListener("useplayer:explain-error", on);
    return () => window.removeEventListener("useplayer:explain-error", on);
  }, [toggleWindow, sendAiMessage, isAr]);

  const renderView = () => {
    switch (playback.activeTab) {
      case "home": return <HomeView />;
      case "player": return <MusicPage />;
      case "songs": return <SongsView />;
      case "artists": return <ArtistsView />;
      case "albums": return <AlbumsView />;
      case "playlists": return <PlaylistsView />;
      case "folders": return <FoldersView />;
      case "videos": return <VideosView />;
      case "images": return <ImagesView />;
      case "documents": return <DocumentsView />;
      case "favorites": return <FavoritesHistoryView />;
      case "equalizer": return <EqualizerStudio />;
      case "ai": return <PolarAiView />;
      case "storage": return <StorageSettingsView />;
      case "trash": return <TrashView />;
      default: return <HomeView />;
    }
  };

  if (isLoading) return <FullpageLoader />;

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="app-root relative flex min-h-screen flex-col overflow-x-hidden bg-[#141414] text-[#f5f5f5]"
      onDragOver={(e) => { if (e.dataTransfer?.types?.includes("Files")) { e.preventDefault(); setWindowDragOver(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setWindowDragOver(false); }}
      onDrop={(e) => {
        setWindowDragOver(false);
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          void importFiles(Array.from(e.dataTransfer.files), prefs.importDest === "opfs" ? "opfs" : "vault", playback.activeTab === "folders" ? selectedFolderId : null);
        }
      }}
    >
      <AnimatePresence>
        {windowDragOver && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-6 backdrop-blur-md">
            <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-sky-400 bg-sky-500/10 px-10 py-12 text-center">
              <Upload className="h-10 w-10 text-sky-300" />
              <p className="text-base font-bold text-white">{isAr ? "أفلت الملفات هنا لاستيرادها" : "Drop files anywhere to import"}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Toaster position="top-center" theme="dark" toastOptions={{ style: { background: "#1b1b1e", border: "1px solid rgba(255,255,255,0.12)", color: "#ffffff", borderRadius: "14px" } }} />
      <DiagnosticToaster />
      <GlobalAudioEngine />

      <header className="app-header sticky top-0 z-40 flex items-center gap-2 border-b border-white/[0.06] bg-[#141414]/80 px-3 py-2.5 backdrop-blur-xl sm:px-5">
        <AppMenu />
        <button type="button" onClick={() => setCommandPaletteOpen(true)} className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-full border border-white/10 bg-white/[0.045] px-3.5 py-2 text-xs text-white/50 transition-colors hover:border-white/20 hover:bg-white/[0.07] sm:max-w-xl">
          <span className="flex min-w-0 items-center gap-2"><Search className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{t(lang, "searchPlaceholder")}</span></span>
          <kbd className="hidden shrink-0 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-white/55 sm:inline-block">Ctrl+K</kbd>
        </button>
        <div className="ms-auto flex shrink-0 items-center gap-1.5">
          <span title={offline.label} className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-medium md:inline-flex ${offline.ready ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300" : "border-amber-400/30 bg-amber-500/10 text-amber-200"}`}>
            {offline.online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}{offline.short}
          </span>
          <button type="button" onClick={() => void linkDeviceFolder()} className="hidden items-center gap-1.5 rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/10 lg:inline-flex">
            <FolderOpen className="h-3.5 w-3.5 text-emerald-400" /><span>{t(lang, "linkFolder")}</span>
          </button>
          <button type="button" onClick={() => setImportModalOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition-transform active:scale-95">
            <Upload className="h-3.5 w-3.5" /><span className="hidden sm:inline">{t(lang, "importFiles")}</span>
          </button>
          <motion.button type="button" whileTap={{ scale: 0.9, rotate: 60 }} whileHover={{ rotate: 30 }} onClick={() => setSettingsOpen(true)} aria-label={isAr ? "الإعدادات" : "Settings"} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/85 hover:bg-white/12">
            <Settings className="h-4 w-4" />
          </motion.button>
        </div>
      </header>

      {hiddenLinkedCount > 0 && (
        <div className="mx-3 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-100 sm:mx-6">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{isAr ? `${hiddenLinkedCount} ملف مخفي لأن صلاحية الوصول إلى مصدره سُحبت أو المصدر اختفى. بياناتها محفوظة وتعود فور تجديد الصلاحية.` : `${hiddenLinkedCount} files hidden because their source permission was revoked or the source is gone. They return when permission is renewed.`}</span>
          <button type="button" className="rounded-full bg-amber-400 px-3 py-1 font-semibold text-black" onClick={async () => { for (const id of hiddenLinkedIds) await requestHandlePermission(id); await loadLibrary(true); }}>{isAr ? "تجديد الصلاحية" : "Renew"}</button>
          <button type="button" className="rounded-full border border-amber-300/40 px-3 py-1" onClick={() => setSettingsOpen(true, "storage")}>{isAr ? "التخزين" : "Storage"}</button>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 pb-32 pt-5 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          <motion.div key={playback.activeTab} initial={{ opacity: 0, y: 10, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
            {renderView()}
          </motion.div>
        </AnimatePresence>
      </main>

      <FloatingWindowsLayer />
      <TaskbarDock />
      <ImageLightbox />
      <AppModals />
      <SettingsCenter />
      <button type="button" className="hidden" onClick={() => setActiveTab("home")} aria-hidden tabIndex={-1} />
    </div>
  );
}
