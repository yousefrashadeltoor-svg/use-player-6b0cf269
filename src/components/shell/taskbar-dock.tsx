"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Clock, FastForward, Film, Image as ImageIcon, Maximize, Music2, Pause, Play, Repeat, Repeat1, Rewind, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { formatDuration } from "@/lib/utils";

/** الشريط السفلي: أزرار التحكم في الصوت والفيديو والصور فقط. بقية الصفحات في القائمة الجانبية المخفية. */
export function TaskbarDock() {
  const {
    media, playback, liveTimeSec, liveDurationSec, setActiveTab, togglePlayPause, playNext, playPrev, cycleRepeatMode, toggleShuffle,
    updatePlayback, setSleepTimerModalOpen, requestSeek, lightboxMediaId, setLightboxMediaId,
  } = useMediaStore();
  const isAr = playback.language === "ar";
  const tab = playback.activeTab;
  const mode: "video" | "image" | "audio" = tab === "videos" ? "video" : tab === "images" ? "image" : "audio";
  const activeTrack = media.find((m) => !m.isTrashed && m.id === playback.activeMediaId) || null;
  const duration = liveDurationSec || activeTrack?.durationSec || 0;
  const pct = duration > 0 ? Math.min(100, (liveTimeSec / duration) * 100) : 0;
  const [timerSec, setTimerSec] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => {
      if (playback.sleepTimerMode === "duration" && playback.sleepTimerEndsAt) setTimerSec(Math.max(0, Math.ceil((playback.sleepTimerEndsAt - Date.now()) / 1000)));
      else setTimerSec(null);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [playback.sleepTimerMode, playback.sleepTimerEndsAt]);

  const images = media.filter((m) => !m.isTrashed && m.category === "image");
  const stepImage = (d: number) => {
    if (!images.length) return;
    const i = images.findIndex((x) => x.id === lightboxMediaId);
    setLightboxMediaId(images[(i + d + images.length) % images.length].id);
  };
  const videoCmd = (cmd: string, value?: number) => window.dispatchEvent(new CustomEvent("useplayer:video-cmd", { detail: { cmd, value } }));

  const Btn = ({ onClick, label, children, active, hide }: { onClick: () => void; label: string; children: React.ReactNode; active?: boolean; hide?: string }) => (
    <motion.button type="button" whileTap={{ scale: 0.88 }} whileHover={{ y: -1 }} onClick={onClick} aria-label={label} title={label}
      className={`${hide ?? ""} flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${active ? "bg-sky-500/20 text-sky-300" : "text-white/75 hover:bg-white/10 hover:text-white"}`}>
      {children}
    </motion.button>
  );

  return (
    <footer className="app-dock fixed inset-x-0 bottom-0 z-[70] pointer-events-none px-2 pb-2 sm:px-4 sm:pb-3" style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
      <div className="app-dock-inner pointer-events-auto relative mx-auto max-w-4xl overflow-hidden rounded-2xl border border-white/14 bg-[#161619]/90 shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-2xl">
        {mode === "audio" && activeTrack && (
          <div className="absolute inset-x-0 top-0 h-[2px] bg-white/10" dir="ltr"><div className="h-full bg-gradient-to-r from-sky-400 to-white" style={{ width: `${pct}%` }} /></div>
        )}
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 sm:px-4">
          <button type="button" onClick={() => setActiveTab(mode === "video" ? "videos" : mode === "image" ? "images" : "player")} className="flex min-w-0 max-w-[34%] items-center gap-2.5 rounded-xl p-1 text-start hover:bg-white/5 sm:max-w-[260px] sm:flex-1">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/12 bg-black/50">
              {mode === "audio" && activeTrack?.coverUrl ? <img src={activeTrack.coverUrl} alt="" className="h-full w-full object-cover" /> : mode === "video" ? <Film className="h-4 w-4 text-white/55" /> : mode === "image" ? <ImageIcon className="h-4 w-4 text-white/55" /> : <Music2 className="h-4 w-4 text-white/55" />}
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block truncate text-xs font-semibold text-white">{mode === "audio" ? activeTrack?.title ?? "USE PLAYER" : mode === "video" ? (isAr ? "مشغل الفيديو" : "Video") : isAr ? "معرض الصور" : "Gallery"}</span>
              <span className="block truncate text-[10px] text-white/55">{mode === "audio" ? (activeTrack ? `${activeTrack.artist || ""} · ${formatDuration(liveTimeSec)}` : isAr ? "جاهز للتشغيل" : "Ready") : isAr ? "عناصر التحكم" : "Controls"}</span>
            </span>
          </button>

          <div className="flex items-center gap-0.5" dir="ltr">
            {mode === "audio" && (
              <>
                <Btn onClick={toggleShuffle} label="Shuffle" active={playback.shuffle} hide="hidden sm:flex"><Shuffle className="h-3.5 w-3.5" /></Btn>
                <Btn onClick={() => void playPrev()} label="Previous"><SkipBack className="h-4 w-4" /></Btn>
                <button type="button" onClick={togglePlayPause} aria-label="Play or pause" className="mx-1 flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow transition-transform hover:scale-105 active:scale-95">
                  {playback.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ms-0.5 h-4 w-4" />}
                </button>
                <Btn onClick={() => void playNext()} label="Next"><SkipForward className="h-4 w-4" /></Btn>
                <Btn onClick={cycleRepeatMode} label="Repeat" active={playback.repeatMode !== "off"} hide="hidden sm:flex">{playback.repeatMode === "one" ? <Repeat1 className="h-3.5 w-3.5" /> : <Repeat className="h-3.5 w-3.5" />}</Btn>
              </>
            )}
            {mode === "video" && (
              <>
                <Btn onClick={() => videoCmd("seek", -10)} label="-10s"><Rewind className="h-4 w-4" /></Btn>
                <button type="button" onClick={() => videoCmd("toggle")} aria-label="Play video" className="mx-1 flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow transition-transform hover:scale-105 active:scale-95"><Play className="ms-0.5 h-4 w-4" /></button>
                <Btn onClick={() => videoCmd("seek", 10)} label="+10s"><FastForward className="h-4 w-4" /></Btn>
                <Btn onClick={() => videoCmd("fullscreen")} label="Fullscreen" hide="hidden sm:flex"><Maximize className="h-3.5 w-3.5" /></Btn>
              </>
            )}
            {mode === "image" && (
              <>
                <Btn onClick={() => stepImage(-1)} label="Previous image"><SkipBack className="h-4 w-4" /></Btn>
                <button type="button" onClick={() => setLightboxMediaId(lightboxMediaId ? null : images[0]?.id ?? null)} aria-label="Open viewer" className="mx-1 flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow transition-transform hover:scale-105 active:scale-95"><ImageIcon className="h-4 w-4" /></button>
                <Btn onClick={() => stepImage(1)} label="Next image"><SkipForward className="h-4 w-4" /></Btn>
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-1 sm:flex-1">
            <button type="button" onClick={() => setSleepTimerModalOpen(true)} title={isAr ? "مؤقت النوم" : "Sleep timer"} className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 font-mono text-[11px] ${playback.sleepTimerMode !== "none" ? "border border-amber-400/30 bg-amber-500/20 text-amber-200" : "text-white/60 hover:bg-white/10"}`}>
              <Clock className="h-3.5 w-3.5" />{timerSec !== null && <span className="tabular-nums">{formatDuration(timerSec)}</span>}
            </button>
            <button type="button" onClick={() => (mode === "video" ? videoCmd("mute") : updatePlayback({ isMuted: !playback.isMuted }, true))} className="hidden rounded-xl p-1.5 text-white/65 hover:bg-white/10 sm:flex" aria-label="Mute">
              {playback.isMuted || playback.volume === 0 ? <VolumeX className="h-4 w-4 text-red-300" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input type="range" min={0} max={1} step={0.01} value={playback.isMuted ? 0 : playback.volume} aria-label="Volume" dir="ltr"
              onChange={(e) => (mode === "video" ? videoCmd("volume", +e.target.value) : updatePlayback({ volume: +e.target.value, isMuted: +e.target.value === 0 }, false))}
              className="hidden h-1 w-20 cursor-pointer accent-sky-400 md:block" />
            {mode === "audio" && activeTrack && <button type="button" onClick={() => requestSeek(0)} className="hidden" aria-hidden />}
          </div>
        </div>
      </div>
    </footer>
  );
}
