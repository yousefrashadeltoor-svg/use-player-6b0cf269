"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  Bookmark,
  Clock,
  FolderOpen,
  ImagePlus,
  ListMusic,
  Mic2,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { formatDuration, parseLrcLyrics } from "@/lib/utils";
import { AudioVisualizer } from "./audio-visualizer";
import { WaveformTrimmer } from "./waveform-trimmer";

type PanelTab = "queue" | "lyrics" | "waveform" | "bookmarks";

/**
 * Literal Liquid Glass `MusicBox` template from `صفحة التشغيل music/components/music-player-ui.tsx`
 * featuring the exact `#glass-distortion` SVG turbulence/displacement filter, mouse-reactive radial
 * specular shine, 3D album-art reveal, spring-staggered playlist, plus Galaxy Edge Lighting,
 * touch/pointer playback gestures, synced LRC lyrics, WaveSurfer trimmer, bookmarks, and zero dummy songs!
 */
export function MusicPlayerUI() {
  const {
    media,
    bookmarks,
    playback,
    liveTimeSec,
    liveDurationSec,
    activeAudioUrl,
    playAudio,
    togglePlayPause,
    playNext,
    playPrev,
    requestSeek,
    cycleRepeatMode,
    toggleShuffle,
    toggleFavorite,
    updatePlayback,
    updateMedia,
    addBookmark,
    deleteBookmark,
    setEditingMedia,
    setImportModalOpen,
    setSleepTimerModalOpen,
    setActiveTab,
    linkDeviceFolder,
  } = useMediaStore();

  const [mousePos, setMousePos] = useState({ x: 300, y: 200 });
  const [panelTab, setPanelTab] = useState<PanelTab>("queue");
  const [editingLyrics, setEditingLyrics] = useState(false);
  const [lyricsDraft, setLyricsDraft] = useState("");
  const [bookmarkLabel, setBookmarkLabel] = useState("");
  const [gestureHud, setGestureHud] = useState<string | null>(null);
  const [useCoverAsBg, setUseCoverAsBg] = useState(false);
  const [isDraggingProgress, setIsDraggingProgress] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const bgUploadRef = useRef<HTMLInputElement>(null);
  const gestureStartRef = useRef<{ x: number; y: number; time: number; vol: number; mode: "none" | "seek" | "vol" } | null>(null);

  const isAr = playback.language === "ar";
  const audioItems = useMemo(() => media.filter((m) => !m.isTrashed && m.category === "audio"), [media]);
  const activeTrack = useMemo(
    () => media.find((m) => !m.isTrashed && m.id === playback.activeMediaId) || null,
    [media, playback.activeMediaId]
  );

  const queueItems = useMemo(() => {
    const byId = new Map(media.filter((m) => !m.isTrashed).map((m) => [m.id, m]));
    const fromQueue = playback.queueIds.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    if (fromQueue.length > 0) return fromQueue;
    return audioItems;
  }, [media, playback.queueIds, audioItems]);

  const trackBookmarks = useMemo(
    () => (activeTrack ? bookmarks.filter((b) => b.mediaFileId === activeTrack.id) : []),
    [bookmarks, activeTrack]
  );

  const parsedLyrics = useMemo(() => parseLrcLyrics(activeTrack?.lyrics || ""), [activeTrack?.lyrics]);

  const activeLyricIndex = useMemo(() => {
    if (!parsedLyrics.synced || parsedLyrics.lines.length === 0) return -1;
    let idx = 0;
    for (let i = 0; i < parsedLyrics.lines.length; i++) {
      if (liveTimeSec >= parsedLyrics.lines[i].timeSec) idx = i;
      else break;
    }
    return idx;
  }, [parsedLyrics, liveTimeSec]);

  useEffect(() => {
    setLyricsDraft(activeTrack?.lyrics || "");
    setEditingLyrics(false);
  }, [activeTrack?.id, activeTrack?.lyrics]);

  // Exact SVG turbulence filter reactivity from `music-player-ui.tsx`
  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = modal.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      setMousePos({ x, y });

      const filter = document.querySelector("#glass-distortion feDisplacementMap");
      if (filter && rect.width > 0 && rect.height > 0) {
        const scaleX = (x / rect.width) * 60;
        const scaleY = (y / rect.height) * 60;
        filter.setAttribute("scale", String(Math.round(Math.min(scaleX, scaleY) + 18)));
      }
    };

    const handleMouseLeave = () => {
      const filter = document.querySelector("#glass-distortion feDisplacementMap");
      if (filter) filter.setAttribute("scale", "48");
    };

    modal.addEventListener("mousemove", handleMouseMove);
    modal.addEventListener("mouseleave", handleMouseLeave);
    return () => {
      modal.removeEventListener("mousemove", handleMouseMove);
      modal.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, []);

  const duration = liveDurationSec || activeTrack?.durationSec || 0;
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (liveTimeSec / duration) * 100)) : 0;
  const remainingSec = Math.max(0, duration - liveTimeSec);

  const seekFromClientX = (clientX: number) => {
    if (!progressRef.current || duration <= 0) return;
    const rect = progressRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    requestSeek(pct * duration);
  };

  // Touch/Pointer gestures on the Album Art surface (horizontal = seek, vertical = volume)
  const onArtPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!playback.gesturesEnabled || !activeTrack) return;
    gestureStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: liveTimeSec,
      vol: playback.volume,
      mode: "none",
    };
  };

  const onArtPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureStartRef.current;
    if (!g || !playback.gesturesEnabled || !activeTrack) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.mode === "none") {
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) g.mode = "seek";
      else if (Math.abs(dy) > 14) g.mode = "vol";
    }
    if (g.mode === "seek" && duration > 0) {
      const target = Math.max(0, Math.min(duration, g.time + dx * 0.35));
      requestSeek(target);
      setGestureHud(`${formatDuration(target)} / ${formatDuration(duration)}`);
    } else if (g.mode === "vol") {
      const nextVol = Math.max(0, Math.min(1, g.vol - dy / 180));
      updatePlayback({ volume: nextVol, isMuted: nextVol === 0 }, false);
      setGestureHud(`${isAr ? "الصوت" : "Vol"} ${Math.round(nextVol * 100)}%`);
    }
  };

  const onArtPointerUp = () => {
    gestureStartRef.current = null;
    setTimeout(() => setGestureHud(null), 450);
  };

  const handleBgUpload = async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("target", "player");
    const res = await fetch("/api/background", { method: "POST", body: fd });
    if (res.ok) {
      const data = await res.json();
      updatePlayback({ playerBgUrl: data.url }, true);
      setUseCoverAsBg(false);
    }
  };

  const backdropUrl =
    useCoverAsBg && activeTrack?.coverUrl ? activeTrack.coverUrl : playback.playerBgUrl || "/images/player-bg.jpg";
  const accentColor = activeTrack?.dominantColor || "#38bdf8";

  return (
    <div
      className="relative flex w-full min-h-[calc(100vh-176px)] items-center justify-center overflow-hidden rounded-3xl border border-white/10 p-3 sm:p-6 lg:p-8 bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: `url('${backdropUrl}')` }}
    >
      {/* Subtle dark readability veil over the golden meadow or active cover */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-500"
        style={{
          background: useCoverAsBg
            ? "rgba(8, 8, 12, 0.55)"
            : "linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.45) 100%)",
          backdropFilter: useCoverAsBg ? "blur(24px)" : "none",
        }}
      />

      {/* Samsung Galaxy Music style Edge Lighting glow when playing */}
      {playback.edgeLighting && playback.isPlaying && (
        <div
          className="pointer-events-none absolute inset-0 rounded-3xl animate-edge-pulse"
          style={{
            boxShadow: `inset 0 0 42px ${accentColor}99, inset 0 0 90px rgba(255,255,255,0.22)`,
          }}
        />
      )}

      {/* Exact SVG Filter for Glass Distortion from repo */}
      <svg style={{ display: "none" }} aria-hidden="true">
        <filter id="glass-distortion">
          <feTurbulence type="turbulence" baseFrequency="0.008" numOctaves="2" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="48" />
        </filter>
      </svg>

      {/* Exact Liquid Glass MusicBox Card — fully responsive & zoom-safe */}
      <motion.div
        ref={modalRef}
        className="glass-card relative w-full max-w-5xl rounded-3xl overflow-hidden shadow-2xl border border-white/25"
        initial={{ opacity: 0, scale: 0.94, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 120, damping: 18 }}
      >
        <div className="glass-filter" />
        <div className="glass-distortion-overlay" />
        <div className="glass-overlay" />
        <div
          className="glass-specular"
          style={{
            background: `radial-gradient(
              circle at ${mousePos.x}px ${mousePos.y}px,
              rgba(255,255,255,0.18) 0%,
              rgba(255,255,255,0.06) 30%,
              rgba(255,255,255,0) 60%
            )`,
          }}
        />

        {/* Glass Content */}
        <div className="glass-content relative z-[4] p-4 sm:p-6 lg:p-7 flex flex-col gap-5">
          {/* Top Header: Exact MusicBox Logo + Sleek Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Music2 className="w-7 h-7 text-white drop-shadow" />
              <span className="text-xl sm:text-2xl font-bold text-white tracking-tight">MusicBox</span>
              {activeTrack?.extension && (
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-mono uppercase text-white/90 backdrop-blur-sm">
                  {activeTrack.extension}
                  {activeTrack.bitrate ? ` · ${Math.round(activeTrack.bitrate / 1000)}k` : ""}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => updatePlayback({ edgeLighting: !playback.edgeLighting }, true)}
                title={isAr ? "إضاءة الحواف" : "Edge Lighting"}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] backdrop-blur-md border transition-colors ${
                  playback.edgeLighting
                    ? "border-sky-300/40 bg-sky-400/25 text-white"
                    : "border-white/15 bg-white/10 text-white/70 hover:bg-white/20"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isAr ? "توهج" : "Edge"}</span>
              </button>
              <button
                type="button"
                onClick={() => setSleepTimerModalOpen(true)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] backdrop-blur-md border transition-colors ${
                  playback.sleepTimerMode !== "none"
                    ? "border-amber-300/40 bg-amber-400/25 text-white"
                    : "border-white/15 bg-white/10 text-white/80 hover:bg-white/20"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isAr ? "المؤقت" : "Timer"}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("equalizer")}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] text-white/85 backdrop-blur-md hover:bg-white/20"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">EQ</span>
              </button>
              {activeTrack?.coverUrl && (
                <button
                  type="button"
                  onClick={() => setUseCoverAsBg((v) => !v)}
                  className={`rounded-full border px-2.5 py-1.5 text-[11px] backdrop-blur-md transition-colors ${
                    useCoverAsBg ? "border-white/40 bg-white/25 text-white" : "border-white/15 bg-white/10 text-white/75"
                  }`}
                >
                  {isAr ? "خلفية الغلاف" : "Cover BG"}
                </button>
              )}
              <button
                type="button"
                onClick={() => bgUploadRef.current?.click()}
                title={isAr ? "تغيير خلفية المشغل" : "Change player wallpaper"}
                className="rounded-full border border-white/15 bg-white/10 p-1.5 text-white/80 hover:bg-white/20"
              >
                <ImagePlus className="h-3.5 w-3.5" />
              </button>
              <input
                ref={bgUploadRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleBgUpload(f);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {/* Main Split Layout (Exact Left Album Art + Controls / Right Playlist & Tabs) */}
          <div className="grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-6 items-start">
            {/* Left Side - Album Art & Controls */}
            <div className="flex flex-col gap-4 w-full max-w-[360px] mx-auto lg:max-w-none">
              {/* Album Art with gesture support */}
              <motion.div
                className="relative bg-black/40 rounded-2xl p-3 backdrop-blur-sm border border-white/15 select-none touch-none"
                initial={{ opacity: 0, scale: 0.9, rotateY: -12 }}
                animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                transition={{ type: "spring", stiffness: 120, damping: 14 }}
                onPointerDown={onArtPointerDown}
                onPointerMove={onArtPointerMove}
                onPointerUp={onArtPointerUp}
                onPointerLeave={onArtPointerUp}
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black/50">
                  {activeTrack?.coverUrl ? (
                    <motion.img
                      key={activeTrack.id}
                      src={activeTrack.coverUrl}
                      alt={activeTrack.title}
                      className="h-full w-full object-cover"
                      initial={{ opacity: 0, scale: 1.04 }}
                      animate={{ opacity: 1, scale: playback.isPlaying ? 1.02 : 1 }}
                      transition={{ duration: 0.45 }}
                      draggable={false}
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-white/10 via-black/40 to-sky-950/50 p-6 text-center">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
                        <Music2 className="h-8 w-8 text-white/80" />
                      </div>
                      <p className="text-xs text-white/70">
                        {activeTrack
                          ? activeTrack.title
                          : isAr
                            ? "اختر مقطعاً أو استورد موسيقاك"
                            : "Pick or import your music"}
                      </p>
                    </div>
                  )}

                  {/* Edit tag/cover quick button */}
                  {activeTrack && (
                    <button
                      type="button"
                      onClick={() => setEditingMedia(activeTrack)}
                      title={isAr ? "تعديل البيانات والغلاف" : "Edit metadata & cover"}
                      className="absolute top-2.5 end-2.5 rounded-full bg-black/55 p-2 text-white/85 backdrop-blur-md hover:bg-black/80 hover:text-white transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Live gesture feedback pill */}
                  <AnimatePresence>
                    {gestureHud && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-xs"
                      >
                        <span className="rounded-full bg-black/80 px-4 py-1.5 text-sm font-semibold text-white font-mono">
                          {gestureHud}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Live Audio Visualizer strip below cover */}
                <div className="mt-2.5 px-1">
                  <AudioVisualizer isPlaying={playback.isPlaying} accentColor={accentColor} height={36} />
                </div>
              </motion.div>

              {/* Exact Glass Player Controls Box (from MusicBox template) */}
              <motion.div
                className="relative rounded-2xl bg-white/12 backdrop-blur-xl p-4 ring-1 ring-white/25 shadow-2xl"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 110, damping: 16, delay: 0.12 }}
              >
                <div
                  className="pointer-events-none absolute inset-0 rounded-2xl"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 60%, rgba(255,255,255,0.01) 100%)",
                  }}
                />
                <div className="relative z-[1]">
                  {/* Song Info */}
                  <div className="mb-3 text-center min-w-0">
                    <h3 className="font-semibold text-sm text-white truncate">
                      {activeTrack
                        ? activeTrack.title
                        : isAr
                          ? "لا يوجد مقطع قيد التشغيل"
                          : "No track selected"}
                    </h3>
                    <p className="text-xs text-white/70 truncate mt-0.5">
                      {activeTrack
                        ? activeTrack.artist || (isAr ? "فنان غير محدد" : "Unknown Artist")
                        : isAr
                          ? "اسحب على الغلاف للتحكم بالصوت أو التقديم"
                          : "Swipe cover to seek or adjust volume"}
                    </p>
                  </div>

                  {/* Progress Bar */}
                  <div className="flex items-center gap-2 mb-3.5" dir="ltr">
                    <span className="text-white/90 text-[11px] font-mono tabular-nums">
                      {formatDuration(liveTimeSec)}
                    </span>
                    <div
                      ref={progressRef}
                      className="flex-1 h-1.5 bg-white/30 rounded-full cursor-pointer relative group"
                      onClick={(e) => seekFromClientX(e.clientX)}
                      onMouseDown={() => setIsDraggingProgress(true)}
                      onMouseUp={() => setIsDraggingProgress(false)}
                      onMouseLeave={() => setIsDraggingProgress(false)}
                      onMouseMove={(e) => isDraggingProgress && seekFromClientX(e.clientX)}
                    >
                      <div
                        className="h-full bg-white rounded-full transition-all duration-100"
                        style={{ width: `${progressPct}%` }}
                      />
                      <div
                        className="absolute top-1/2 w-3 h-3 bg-white rounded-full shadow opacity-0 group-hover:opacity-100 transition-opacity"
                        style={{ left: `${progressPct}%`, transform: "translate(-50%, -50%)" }}
                      />
                    </div>
                    <span className="text-white/90 text-[11px] font-mono tabular-nums">
                      -{formatDuration(remainingSec)}
                    </span>
                  </div>

                  {/* Control Buttons (Exact spring physics from template) */}
                  <div className="flex items-center justify-between" dir="ltr">
                    <motion.button
                      type="button"
                      onClick={() => activeTrack && void toggleFavorite(activeTrack)}
                      className="text-white/90 hover:text-white p-1.5"
                      whileHover={{ scale: 1.12, rotate: 12 }}
                      whileTap={{ scale: 0.9 }}
                      title={isAr ? "المفضلة" : "Favorite"}
                    >
                      <Star
                        className={`w-4.5 h-4.5 ${activeTrack?.isFavorite ? "fill-amber-400 text-amber-400" : ""}`}
                      />
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={toggleShuffle}
                      className={`p-1.5 ${playback.shuffle ? "text-sky-300" : "text-white/70 hover:text-white"}`}
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.9 }}
                      title={isAr ? "عشوائي" : "Shuffle"}
                    >
                      <Shuffle className="w-4 h-4" />
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={() => void playPrev()}
                      className="text-white p-1.5"
                      whileHover={{ scale: 1.12, x: -2 }}
                      whileTap={{ scale: 0.9 }}
                      title={isAr ? "السابق" : "Previous"}
                    >
                      <SkipBack className="w-5 h-5" />
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={togglePlayPause}
                      className="bg-white text-black rounded-full p-2.5 shadow-lg"
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      title={playback.isPlaying ? (isAr ? "إيقاف" : "Pause") : (isAr ? "تشغيل" : "Play")}
                    >
                      <motion.div animate={{ rotate: playback.isPlaying ? 180 : 0 }} transition={{ duration: 0.25 }}>
                        {playback.isPlaying ? (
                          <Pause className="w-5 h-5" />
                        ) : (
                          <Play className="w-5 h-5 ml-0.5" />
                        )}
                      </motion.div>
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={() => void playNext()}
                      className="text-white p-1.5"
                      whileHover={{ scale: 1.12, x: 2 }}
                      whileTap={{ scale: 0.9 }}
                      title={isAr ? "التالي" : "Next"}
                    >
                      <SkipForward className="w-5 h-5" />
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={cycleRepeatMode}
                      className={`relative p-1.5 ${
                        playback.repeatMode !== "off" ? "text-sky-300" : "text-white/75 hover:text-white"
                      }`}
                      whileHover={{ scale: 1.12, rotate: -12 }}
                      whileTap={{ scale: 0.9 }}
                      title={isAr ? `التكرار: ${playback.repeatMode}` : `Repeat: ${playback.repeatMode}`}
                    >
                      {playback.repeatMode === "one" ? (
                        <Repeat1 className="w-4.5 h-4.5" />
                      ) : (
                        <Repeat className="w-4.5 h-4.5" />
                      )}
                      {playback.repeatMode === "ab" && (
                        <span className="absolute -top-0.5 -right-1 text-[8px] font-bold text-amber-300">AB</span>
                      )}
                    </motion.button>
                  </div>

                  {/* Volume + Speed compact row */}
                  <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center gap-2.5" dir="ltr">
                    <button
                      type="button"
                      onClick={() => updatePlayback({ isMuted: !playback.isMuted }, true)}
                      className="text-white/75 hover:text-white"
                    >
                      {playback.isMuted || playback.volume === 0 ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={playback.isMuted ? 0 : playback.volume}
                      onChange={(e) =>
                        updatePlayback({ volume: Number(e.target.value), isMuted: Number(e.target.value) === 0 })
                      }
                      className="flex-1 studio-range"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const speeds = [0.75, 1, 1.25, 1.5, 2];
                        const idx = speeds.indexOf(playback.playbackRate);
                        const next = speeds[(idx + 1) % speeds.length];
                        updatePlayback({ playbackRate: next }, true);
                      }}
                      className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-mono text-white hover:bg-white/25"
                    >
                      {playback.playbackRate}x
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Right Side - Playlist Queue + Synced Lyrics + WaveSurfer + Bookmarks */}
            <div className="flex flex-col h-full min-h-[380px] max-h-[500px] rounded-2xl bg-black/25 backdrop-blur-md border border-white/12 p-3 sm:p-4 overflow-hidden">
              {/* Sub-tabs pill switcher */}
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-3 mb-2 border-b border-white/10">
                {(
                  [
                    { id: "queue", icon: ListMusic, label: isAr ? `القائمة (${queueItems.length})` : `Queue (${queueItems.length})` },
                    { id: "lyrics", icon: Mic2, label: isAr ? "الكلمات" : "Lyrics" },
                    { id: "waveform", icon: Activity, label: isAr ? "الموجات والقص" : "Wave & Trim" },
                    { id: "bookmarks", icon: Bookmark, label: isAr ? "العلامات" : "Bookmarks" },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = panelTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPanelTab(tab.id)}
                      className={`relative shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                        active ? "text-black" : "text-white/75 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="player-subtab-pill"
                          className="absolute inset-0 rounded-full bg-white"
                          transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Right Panel Content */}
              <div className="flex-1 overflow-y-auto scrollbar-thin pe-1">
                {panelTab === "queue" && (
                  <>
                    {queueItems.length === 0 ? (
                      <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 text-center p-6">
                        <Music2 className="h-10 w-10 text-white/35" />
                        <p className="text-sm font-medium text-white/90">
                          {isAr ? "مكتبة الموسيقى فارغة وجاهزة لملفاتك" : "Your music queue is ready for your files"}
                        </p>
                        <p className="text-xs text-white/60 max-w-xs">
                          {isAr
                            ? "استورد ملفات MP3 / FLAC / WAV / M4A أو اربط مجلد الموسيقى من جهازك مباشرة بدون نسخ."
                            : "Import MP3 / FLAC / WAV / M4A tracks or link a local music folder in-place."}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                          <button
                            type="button"
                            onClick={() => setImportModalOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-white/90"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            {isAr ? "استيراد موسيقى" : "Import Music"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void linkDeviceFolder()}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/20"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            {isAr ? "ربط مجلد من الجهاز" : "Link Folder"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {queueItems.map((song, index) => {
                          const isCurrent = activeTrack?.id === song.id;
                          return (
                            <motion.div
                              key={song.id}
                              onClick={() => void playAudio(song, queueItems.map((q) => q.id))}
                              className={`flex items-center gap-3 p-2.5 rounded-xl transition-colors cursor-pointer group ${
                                isCurrent ? "bg-white/20 ring-1 ring-white/30" : "hover:bg-white/10"
                              }`}
                              initial={{ opacity: 0, y: 12 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                type: "spring",
                                stiffness: 140,
                                damping: 18,
                                delay: Math.min(index * 0.03, 0.3),
                              }}
                              whileHover={{ scale: 1.01, x: isAr ? -3 : 3 }}
                              whileTap={{ scale: 0.99 }}
                            >
                              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-black/40 border border-white/10">
                                {song.coverUrl ? (
                                  <motion.img
                                    src={song.coverUrl}
                                    alt={song.title}
                                    className="w-full h-full object-cover"
                                    whileHover={{ scale: 1.1, rotate: 4 }}
                                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center">
                                    <Music2 className="h-5 w-5 text-white/55" />
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <h4 className="text-white font-medium text-sm truncate">{song.title}</h4>
                                <p className="text-white/70 text-xs truncate">
                                  {song.artist || (isAr ? "فنان غير محدد" : "Unknown Artist")}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void toggleFavorite(song);
                                }}
                                className="opacity-70 group-hover:opacity-100 p-1"
                              >
                                <Star
                                  className={`h-3.5 w-3.5 ${
                                    song.isFavorite ? "fill-amber-400 text-amber-400" : "text-white/50"
                                  }`}
                                />
                              </button>
                              <span className="text-white/75 text-xs font-mono tabular-nums shrink-0">
                                {formatDuration(song.durationSec)}
                              </span>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {panelTab === "lyrics" && (
                  <div className="space-y-3 p-1">
                    {!activeTrack ? (
                      <p className="text-center text-xs text-white/60 py-16">
                        {isAr ? "شغّل مقطعاً صوتياً لعرض أو إضافة الكلمات المتزامنة (LRC)" : "Select a track to view or edit LRC lyrics"}
                      </p>
                    ) : editingLyrics ? (
                      <div className="space-y-2.5">
                        <textarea
                          value={lyricsDraft}
                          onChange={(e) => setLyricsDraft(e.target.value)}
                          rows={10}
                          placeholder={
                            isAr
                              ? "الصق كلمات الأغنية أو صيغة LRC المتزامنة مثل:\n[00:12.50] السطر الأول..."
                              : "Paste plain lyrics or synced LRC lines:\n[00:12.50] First line..."
                          }
                          className="w-full rounded-xl border border-white/20 bg-black/40 p-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/40"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateMedia(activeTrack.id, { lyrics: lyricsDraft });
                              setEditingLyrics(false);
                            }}
                            className="rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-black"
                          >
                            {isAr ? "حفظ الكلمات" : "Save Lyrics"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLyrics(false)}
                            className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white/80"
                          >
                            {isAr ? "إلغاء" : "Cancel"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-white/60">
                            {parsedLyrics.synced
                              ? isAr ? "كلمات متزامنة LRC (اضغط أي سطر للقفز)" : "Synced LRC (tap line to seek)"
                              : isAr ? "كلمات المقطع" : "Track lyrics"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingLyrics(true)}
                            className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/20"
                          >
                            {isAr ? "تعديل / إضافة" : "Edit / Add"}
                          </button>
                        </div>
                        {parsedLyrics.lines.length === 0 ? (
                          <div className="py-14 text-center text-xs text-white/55">
                            {isAr ? "لا توجد كلمات محفوظة لهذا المقطع بعد." : "No lyrics saved for this track yet."}
                          </div>
                        ) : (
                          <div className="space-y-2 py-2">
                            {parsedLyrics.lines.map((line, i) => {
                              const active = parsedLyrics.synced && i === activeLyricIndex;
                              return (
                                <button
                                  key={`${i}-${line.timeSec}`}
                                  type="button"
                                  onClick={() => parsedLyrics.synced && requestSeek(line.timeSec)}
                                  className={`block w-full text-start rounded-lg px-2.5 py-1.5 transition-all ${
                                    active
                                      ? "bg-white/15 text-base font-semibold text-white scale-[1.01]"
                                      : "text-sm text-white/65 hover:text-white/90"
                                  }`}
                                >
                                  {line.text || "♪"}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {panelTab === "waveform" && (
                  <WaveformTrimmer
                    audioUrl={activeAudioUrl}
                    title={activeTrack?.title || "track"}
                    durationSec={duration}
                    currentTimeSec={liveTimeSec}
                    lang={playback.language}
                    onSeek={requestSeek}
                    onSetAbLoop={(start, end) =>
                      updatePlayback({ repeatMode: "ab", abStartSec: start, abEndSec: end }, true)
                    }
                  />
                )}

                {panelTab === "bookmarks" && (
                  <div className="space-y-3 p-1">
                    {activeTrack && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const label = bookmarkLabel.trim() || `${isAr ? "علامة عند" : "Marker at"} ${formatDuration(liveTimeSec)}`;
                          await addBookmark(activeTrack.id, label, liveTimeSec);
                          setBookmarkLabel("");
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={bookmarkLabel}
                          onChange={(e) => setBookmarkLabel(e.target.value)}
                          placeholder={
                            isAr
                              ? `أضف علامة عند ${formatDuration(liveTimeSec)}...`
                              : `Bookmark at ${formatDuration(liveTimeSec)}...`
                          }
                          className="flex-1 rounded-full bg-white/10 px-3.5 py-2 text-xs text-white placeholder:text-white/50 focus:outline-none focus:ring-1 focus:ring-white/30"
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-2 text-xs font-semibold text-black"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {isAr ? "حفظ" : "Add"}
                        </button>
                      </form>
                    )}
                    {trackBookmarks.length === 0 ? (
                      <p className="text-center text-xs text-white/55 py-12">
                        {isAr ? "لا توجد علامات زمنية لهذا المقطع بعد." : "No timestamp bookmarks yet."}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {trackBookmarks.map((b) => (
                          <div
                            key={b.id}
                            className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs text-white"
                          >
                            <button
                              type="button"
                              onClick={() => requestSeek(b.timestampSec)}
                              className="flex items-center gap-2.5 text-start flex-1 min-w-0"
                            >
                              <span className="rounded bg-black/40 px-2 py-0.5 font-mono text-[11px] text-sky-300">
                                {formatDuration(b.timestampSec)}
                              </span>
                              <span className="truncate">{b.label}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteBookmark(b.id)}
                              className="text-white/50 hover:text-red-400 p-1"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
