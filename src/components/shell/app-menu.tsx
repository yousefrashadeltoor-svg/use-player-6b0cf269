"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Disc3, FileText, Film, Folder, HardDrive, Home, Image as ImageIcon, LayoutGrid, Languages, ListMusic, Music, Music2, Settings, Sliders, Star, Trash2, Upload, UserRound, X } from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { SnowflakeIcon } from "@/components/icons/snowflake-icon";
import type { AppTab } from "@/lib/types";

type Item = { id: AppTab | "settings" | "import" | "lang"; ar: string; en: string; icon: React.ComponentType<{ className?: string }>; hue: string };

const ITEMS: Item[] = [
  { id: "home", ar: "الرئيسية", en: "Home", icon: Home, hue: "#38bdf8" },
  { id: "player", ar: "المشغل", en: "Player", icon: Music2, hue: "#a78bfa" },
  { id: "ai", ar: "المساعد", en: "Assistant", icon: SnowflakeIcon, hue: "#22d3ee" },
  { id: "songs", ar: "الأغاني", en: "Songs", icon: Music, hue: "#fb7185" },
  { id: "artists", ar: "الفنانون", en: "Artists", icon: UserRound, hue: "#f472b6" },
  { id: "albums", ar: "الألبومات", en: "Albums", icon: Disc3, hue: "#fb923c" },
  { id: "playlists", ar: "قوائم التشغيل", en: "Playlists", icon: ListMusic, hue: "#34d399" },
  { id: "equalizer", ar: "المعادل", en: "Equalizer", icon: Sliders, hue: "#facc15" },
  { id: "folders", ar: "المجلدات", en: "Folders", icon: Folder, hue: "#60a5fa" },
  { id: "videos", ar: "الفيديو", en: "Videos", icon: Film, hue: "#c084fc" },
  { id: "images", ar: "الصور", en: "Images", icon: ImageIcon, hue: "#2dd4bf" },
  { id: "documents", ar: "المستندات", en: "Documents", icon: FileText, hue: "#fbbf24" },
  { id: "favorites", ar: "المفضلة", en: "Favorites", icon: Star, hue: "#f59e0b" },
  { id: "storage", ar: "التخزين", en: "Storage", icon: HardDrive, hue: "#94a3b8" },
  { id: "trash", ar: "المحذوفات", en: "Trash", icon: Trash2, hue: "#f87171" },
  { id: "import", ar: "استيراد", en: "Import", icon: Upload, hue: "#4ade80" },
  { id: "lang", ar: "English", en: "عربي", icon: Languages, hue: "#e879f9" },
  { id: "settings", ar: "الإعدادات", en: "Settings", icon: Settings, hue: "#ffffff" },
];

export function AppMenu() {
  const { menuOpen, setMenuOpen, playback, setActiveTab, setImportModalOpen, setSettingsOpen, updatePlayback, media } = useMediaStore();
  const isAr = playback.language === "ar";
  const trash = media.filter((m) => m.isTrashed).length;

  const onPick = (it: Item) => {
    setMenuOpen(false);
    if (it.id === "settings") setSettingsOpen(true);
    else if (it.id === "import") setImportModalOpen(true);
    else if (it.id === "lang") updatePlayback({ language: isAr ? "en" : "ar" }, true);
    else setActiveTab(it.id as AppTab);
  };

  return (
    <>
      <motion.button
        type="button" aria-label={isAr ? "القائمة" : "Menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}
        whileTap={{ scale: 0.9 }} whileHover={{ scale: 1.05 }}
        className="app-menu-btn relative z-[96] flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-white/90 hover:bg-white/12"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={menuOpen ? "x" : "g"} initial={{ rotate: -90, opacity: 0, scale: 0.6 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} exit={{ rotate: 90, opacity: 0, scale: 0.6 }} transition={{ duration: 0.18 }}>
            {menuOpen ? <X className="h-5 w-5" /> : <LayoutGrid className="h-5 w-5" />}
          </motion.span>
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenuOpen(false)} className="fixed inset-0 z-[94] bg-black/60 backdrop-blur-sm" />
            <motion.nav
              key="panel" aria-label="Pages"
              initial={{ clipPath: "circle(0px at 28px 28px)", opacity: 0.6 }}
              animate={{ clipPath: "circle(160% at 28px 28px)", opacity: 1 }}
              exit={{ clipPath: "circle(0px at 28px 28px)", opacity: 0 }}
              transition={{ type: "spring", stiffness: 140, damping: 26, mass: 0.9 }}
              className="app-menu-panel fixed start-2 top-2 z-[95] max-h-[calc(100dvh-1rem)] w-[min(94vw,430px)] overflow-y-auto rounded-3xl border border-white/15 bg-[#17171a]/95 p-4 pt-16 shadow-[0_30px_90px_rgba(0,0,0,.7)] backdrop-blur-2xl"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-sky-500/15 to-transparent" />
              <div className="absolute start-16 top-3.5 flex flex-col leading-tight">
                <span className="text-sm font-black tracking-wide text-white">USE PLAYER</span>
                <span className="text-[10px] text-white/45">Developed by Joseph MR</span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {ITEMS.map((it, i) => {
                  const Icon = it.icon;
                  const active = playback.activeTab === it.id;
                  return (
                    <motion.button
                      key={it.id} type="button" onClick={() => onPick(it)}
                      initial={{ opacity: 0, y: 16, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: 0.05 + i * 0.022, type: "spring", stiffness: 380, damping: 22 }}
                      whileHover={{ y: -3, scale: 1.04 }} whileTap={{ scale: 0.93 }}
                      className={`relative flex flex-col items-center gap-1.5 rounded-2xl border px-1.5 py-3 text-center transition-colors ${active ? "border-white/30 bg-white/12" : "border-white/8 bg-white/[0.04] hover:bg-white/[0.09]"}`}
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl shadow-inner" style={{ background: `linear-gradient(145deg, ${it.hue}33, ${it.hue}0d)`, color: it.hue, border: `1px solid ${it.hue}44` }}>
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-[11px] font-semibold leading-tight text-white/90">{isAr ? it.ar : it.en}</span>
                      {it.id === "trash" && trash > 0 && <span className="absolute end-1.5 top-1.5 rounded-full bg-red-500 px-1.5 text-[9px] font-bold text-white">{trash}</span>}
                    </motion.button>
                  );
                })}
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
