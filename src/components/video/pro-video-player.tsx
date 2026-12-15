"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  FastForward,
  FlipHorizontal,
  Headphones,
  Lock,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Rewind,
  RotateCw,
  Subtitles,
  Sun,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  AppWindow,
} from "lucide-react";
import { toast } from "sonner";
import type { MediaFileItem, VideoAspect } from "@/lib/types";
import { useMediaStore } from "@/store/use-media-store";
import { audioDsp } from "@/lib/audio-engine";
import { formatDuration } from "@/lib/utils";

const ASPECT_CYCLE: VideoAspect[] = ["fit", "fill", "stretch", "16:9", "4:3", "21:9"];
const SPEED_CYCLE = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5];

interface ProVideoPlayerProps {
  video: MediaFileItem;
  compact?: boolean;
}

export function ProVideoPlayer({ video, compact = false }: ProVideoPlayerProps) {
  const {
    playback,
    updatePlayback,
    resolveMediaUrl,
    playAudio,
    uploadMediaCover,
    uploadMediaSubtitle,
    toggleWindow,
  } = useMediaStore();

  const isAr = playback.language === "ar";
  const videoRef = useRef<HTMLVideoElement>(null);
  // صوت الفيديو مستقل تماماً عن صوت الموسيقى
  const [vVol, setVVolState] = useState<{ volume: number; muted: boolean }>(() => {
    try { return JSON.parse(localStorage.getItem("use-player-video-volume") || "") as { volume: number; muted: boolean }; } catch { return { volume: 0.9, muted: false }; }
  });
  const setVVol = (v: { volume: number; muted: boolean }) => {
    setVVolState(v);
    try { localStorage.setItem("use-player-video-volume", JSON.stringify(v)); } catch { /* ignore */ }
  };
  const vVolRef = useRef(vVol);
  vVolRef.current = vVol;
  useEffect(() => {
    const on = (e: Event) => {
      const { cmd, value } = (e as CustomEvent<{ cmd: string; value?: number }>).detail;
      const el = videoRef.current;
      if (!el) return;
      if (cmd === "toggle") { if (el.paused) void el.play(); else el.pause(); }
      else if (cmd === "seek") el.currentTime = Math.max(0, el.currentTime + (value ?? 10));
      else if (cmd === "fullscreen") { if (document.fullscreenElement) void document.exitFullscreen(); else void el.parentElement?.requestFullscreen?.(); }
      else if (cmd === "volume") setVVol({ volume: value ?? 1, muted: (value ?? 1) === 0 });
      else if (cmd === "mute") setVVol({ ...vVolRef.current, muted: !vVolRef.current.muted });
    };
    window.addEventListener("useplayer:video-cmd", on);
    return () => window.removeEventListener("useplayer:video-cmd", on);
  }, []);
  const containerRef = useRef<HTMLDivElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaveRef = useRef<number>(0);
  const lastTapRef = useRef<{ time: number; side: "left" | "right" | "center" }>({ time: 0, side: "center" });

  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video.durationSec || 0);
  const [showControls, setShowControls] = useState(true);
  const [locked, setLocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [isSpeedHolding, setIsSpeedHolding] = useState(false);
  const [subtitlesOn, setSubtitlesOn] = useState(Boolean(video.subtitleUrl));
  const [abStart, setAbStart] = useState<number | null>(null);
  const [abEnd, setAbEnd] = useState<number | null>(null);
  const [rippleSide, setRippleSide] = useState<"left" | "right" | null>(null);
  const [osd, setOsd] = useState<{ kind: "vol" | "bright" | "seek" | "info"; text: string; pct?: number } | null>(null);

  const gestureRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    side: "left" | "right" | "center";
    mode: "none" | "vol" | "bright" | "seek";
    startTime: number;
    startVol: number;
    startBright: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    side: "center",
    mode: "none",
    startTime: 0,
    startVol: 0.85,
    startBright: 100,
    moved: false,
  });

  const showOsd = useCallback((next: { kind: "vol" | "bright" | "seek" | "info"; text: string; pct?: number }) => {
    setOsd(next);
  }, []);

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
      }
    }, 3200);
  }, []);

  // Resolve URL and attach HLS.js if .m3u8
  useEffect(() => {
    let cancelled = false;
    let hlsInstance: { destroy: () => void } | null = null;

    setSrc(null);
    setAbStart(null);
    setAbEnd(null);
    setZoom(1);

    void resolveMediaUrl(video).then(async (url) => {
      if (cancelled || !url) return;
      setSrc(url);
      const el = videoRef.current;
      if (!el) return;

      const isHls = video.extension === "m3u8" || url.includes(".m3u8");
      if (isHls) {
        const { default: Hls } = await import("hls.js");
        if (cancelled) return;
        if (Hls.isSupported()) {
          const hls = new Hls();
          hls.loadSource(url);
          hls.attachMedia(el);
          hlsInstance = hls;
        } else {
          el.src = url;
        }
      } else {
        el.src = url;
      }
    });

    return () => {
      cancelled = true;
      hlsInstance?.destroy();
    };
  }, [video, resolveMediaUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = vVol.muted ? 0 : vVol.volume;
    el.playbackRate = isSpeedHolding ? 2.0 : playback.playbackRate;
  }, [vVol.volume, vVol.muted, playback.playbackRate, isSpeedHolding]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    audioDsp.attachElement(el);
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
    revealControls();
  };

  const seekBy = (delta: number) => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.duration)) return;
    el.currentTime = Math.max(0, Math.min(el.duration, el.currentTime + delta));
    setCurrentTime(el.currentTime);
    setRippleSide(delta < 0 ? "left" : "right");
    setTimeout(() => setRippleSide(null), 500);
  };

  // Pointer Gesture Surface (Left = Brightness, Right = Volume, Horizontal = Seek, Double-tap = ±10s, Hold = 2x)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (locked || !playback.gesturesEnabled) return;
    if ((e.target as HTMLElement).closest("[data-controls]")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const side: "left" | "right" | "center" = relX < 0.35 ? "left" : relX > 0.65 ? "right" : "center";

    gestureRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      side,
      mode: "none",
      startTime: videoRef.current?.currentTime || 0,
      startVol: vVol.volume,
      startBright: playback.brightness,
      moved: false,
    };

    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      if (gestureRef.current.active && !gestureRef.current.moved && videoRef.current && !videoRef.current.paused) {
        setIsSpeedHolding(true);
        showOsd({ kind: "info", text: "2.0x ▶▶" });
      }
    }, 450);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || locked || !playback.gesturesEnabled) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      g.moved = true;
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    }

    if (g.mode === "none" && g.moved) {
      if (Math.abs(dx) > Math.abs(dy)) {
        g.mode = "seek";
      } else if (g.side === "right") {
        g.mode = "vol";
      } else if (g.side === "left") {
        g.mode = "bright";
      } else {
        g.mode = "vol";
      }
    }

    if (g.mode === "seek" && videoRef.current && duration > 0) {
      const delta = dx * 0.28;
      const target = Math.max(0, Math.min(duration, g.startTime + delta));
      videoRef.current.currentTime = target;
      setCurrentTime(target);
      showOsd({
        kind: "seek",
        text: `${formatDuration(target)} (${delta >= 0 ? "+" : ""}${Math.round(delta)}s)`,
        pct: (target / duration) * 100,
      });
    } else if (g.mode === "vol") {
      const next = Math.max(0, Math.min(1, g.startVol - dy / 190));
      setVVol({ volume: next, muted: next === 0 });
      showOsd({
        kind: "vol",
        text: `${isAr ? "الصوت" : "Volume"} ${Math.round(next * 100)}%`,
        pct: next * 100,
      });
    } else if (g.mode === "bright") {
      const next = Math.max(20, Math.min(180, Math.round(g.startBright - dy / 1.4)));
      updatePlayback({ brightness: next }, false);
      showOsd({
        kind: "bright",
        text: `${isAr ? "الإضاءة" : "Brightness"} ${next}%`,
        pct: ((next - 20) / 160) * 100,
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    if (isSpeedHolding) {
      setIsSpeedHolding(false);
      setOsd(null);
      g.active = false;
      return;
    }
    if (!g.active) return;
    g.active = false;

    if (g.moved) {
      setTimeout(() => setOsd(null), 550);
      return;
    }

    if ((e.target as HTMLElement).closest("[data-controls]")) return;

    const now = Date.now();
    if (now - lastTapRef.current.time < 280 && lastTapRef.current.side === g.side) {
      if (g.side === "left") seekBy(-10);
      else if (g.side === "right") seekBy(10);
      else togglePlay();
      lastTapRef.current = { time: 0, side: "center" };
    } else {
      lastTapRef.current = { time: now, side: g.side };
      setShowControls((prev) => !prev);
    }
  };

  const takeScreenshot = async () => {
    const el = videoRef.current;
    if (!el || el.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(el, 0, 0);
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${video.title}_${Math.round(el.currentTime)}s.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success(isAr ? "تم حفظ لقطة الشاشة PNG" : "Screenshot saved", {
        action: {
          label: isAr ? "تعيين كغلاف" : "Set as cover",
          onClick: () => {
            void uploadMediaCover(video.id, new File([blob], "cover.png", { type: "image/png" }));
          },
        },
      });
    }, "image/png");
  };

  const toggleFullscreen = async () => {
    const box = containerRef.current;
    if (!box) return;
    if (!document.fullscreenElement) {
      await box.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  const togglePiP = async () => {
    const el = videoRef.current;
    if (!el) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await el.requestPictureInPicture();
      } else {
        toggleWindow("mini-video", video.title);
      }
    } catch {
      toggleWindow("mini-video", video.title);
    }
  };

  const cycleAspect = () => {
    const idx = ASPECT_CYCLE.indexOf(playback.videoAspect);
    const next = ASPECT_CYCLE[(idx + 1) % ASPECT_CYCLE.length];
    updatePlayback({ videoAspect: next }, true);
    showOsd({ kind: "info", text: `${isAr ? "الأبعاد:" : "Aspect:"} ${next}` });
    setTimeout(() => setOsd(null), 900);
  };

  const handleAbToggle = () => {
    if (abStart === null) {
      setAbStart(currentTime);
      toast.info(`${isAr ? "نقطة A:" : "Point A:"} ${formatDuration(currentTime)}`);
    } else if (abEnd === null && currentTime > abStart + 1) {
      setAbEnd(currentTime);
      toast.success(`${isAr ? "تكرار A-B نشط:" : "A-B Loop:"} ${formatDuration(abStart)} → ${formatDuration(currentTime)}`);
    } else {
      setAbStart(null);
      setAbEnd(null);
      toast.info(isAr ? "تم إلغاء تكرار A-B" : "A-B Loop cleared");
    }
  };

  const objectClass =
    playback.videoAspect === "fill"
      ? "object-cover w-full h-full"
      : playback.videoAspect === "stretch"
        ? "object-fill w-full h-full"
        : "object-contain w-full h-full";

  const customAspectStyle: React.CSSProperties =
    playback.videoAspect === "16:9"
      ? { aspectRatio: "16 / 9", width: "100%", height: "auto", maxHeight: "100%" }
      : playback.videoAspect === "4:3"
        ? { aspectRatio: "4 / 3", width: "auto", height: "100%", maxWidth: "100%" }
        : playback.videoAspect === "21:9"
          ? { aspectRatio: "21 / 9", width: "100%", height: "auto", maxHeight: "100%" }
          : {};

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className={`relative w-full overflow-hidden bg-black select-none touch-none flex items-center justify-center ${
        compact ? "h-full rounded-b-2xl" : "aspect-video max-h-[68vh] rounded-2xl border border-white/10 shadow-2xl"
      }`}
      onMouseMove={revealControls}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        gestureRef.current.active = false;
        setIsSpeedHolding(false);
      }}
    >
      <video
        ref={videoRef}
        playsInline
        crossOrigin="anonymous"
        className={`${objectClass} transition-transform duration-200`}
        style={{
          ...customAspectStyle,
          filter: `brightness(${playback.brightness}%)`,
          transform: `scale(${zoom * (playback.videoMirror ? -1 : 1)}, ${zoom}) rotate(${playback.videoRotation}deg)`,
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration)) setDuration(el.duration);
          if (video.lastPositionSec > 2 && video.lastPositionSec < el.duration - 4) {
            el.currentTime = video.lastPositionSec;
          }
          el.volume = vVol.muted ? 0 : vVol.volume;
          el.playbackRate = playback.playbackRate;
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
          if (videoRef.current) {
            fetch(`/api/media/${encodeURIComponent(video.id)}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ lastPositionSec: videoRef.current.currentTime }),
            }).catch(() => {});
          }
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setCurrentTime(t);
          if (abStart !== null && abEnd !== null && t >= abEnd) {
            e.currentTarget.currentTime = abStart;
          }
          const now = Date.now();
          if (now - lastSaveRef.current > 6000) {
            lastSaveRef.current = now;
            fetch(`/api/media/${encodeURIComponent(video.id)}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ lastPositionSec: t }),
            }).catch(() => {});
          }
        }}
        onEnded={(e) => {
          if (playback.repeatMode === "one") {
            e.currentTarget.currentTime = 0;
            void e.currentTarget.play();
          }
        }}
      >
        {video.subtitleUrl && subtitlesOn && (
          <track kind="subtitles" src={video.subtitleUrl} srcLang="ar" label="Subtitles" default />
        )}
      </video>

      {!src && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-white/70">
          {isAr ? "جارٍ تجهيز بث الفيديو..." : "Loading video stream..."}
        </div>
      )}

      {/* Double-tap seek ripple badges */}
      <AnimatePresence>
        {rippleSide && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${
              rippleSide === "left" ? "left-10" : "right-10"
            } flex items-center gap-1.5 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md`}
          >
            {rippleSide === "left" ? <Rewind className="h-4 w-4" /> : <FastForward className="h-4 w-4" />}
            <span>{rippleSide === "left" ? "-10s" : "+10s"}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Gesture OSD (Volume / Brightness / Seek / 2x Hold) */}
      <AnimatePresence>
        {osd && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-black/75 px-5 py-3 backdrop-blur-xl text-white shadow-2xl"
          >
            <div className="flex items-center gap-2 text-sm font-semibold font-mono">
              {osd.kind === "vol" && <Volume2 className="h-4 w-4 text-sky-400" />}
              {osd.kind === "bright" && <Sun className="h-4 w-4 text-amber-400" />}
              <span>{osd.text}</span>
            </div>
            {osd.pct !== undefined && (
              <div className="h-1.5 w-36 overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-white transition-all" style={{ width: `${Math.max(0, Math.min(100, osd.pct))}%` }} />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Screen Lock Unlock Floating Button */}
      {locked && (
        <button
          data-controls
          type="button"
          onClick={() => setLocked(false)}
          className="absolute top-4 left-4 z-30 flex items-center gap-1.5 rounded-full border border-white/25 bg-black/70 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-md hover:bg-black/90"
        >
          <Unlock className="h-3.5 w-3.5 text-amber-400" />
          <span>{isAr ? "إلغاء قفل الشاشة" : "Unlock"}</span>
        </button>
      )}

      {/* Overlay Controls */}
      {!locked && (
        <div
          className={`pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/85 via-transparent to-black/60 transition-opacity duration-300 ${
            showControls || !playing ? "opacity-100" : "opacity-0"
          }`}
        >
          {/* Top Bar */}
          <div data-controls className="pointer-events-auto flex items-center justify-between gap-2 p-3 sm:p-4">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate">{video.title}</h3>
              {!compact && (
                <p className="text-[10px] text-white/60">
                  {isAr
                    ? "إيماءات: سحب يسار للإضاءة · يمين للصوت · أفقي للتقديم · ضغط مطول 2x"
                    : "Gestures: Left swipe brightness · Right volume · Horizontal seek · Hold 2x"}
                </p>
              )}
            </div>

            {!compact && (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void playAudio(video, undefined, true);
                    toast.success(isAr ? "يتم الآن تشغيل الفيديو كصوت في الخلفية" : "Playing video as background audio");
                  }}
                  title={isAr ? "تشغيل كصوت في الخلفية" : "Play as Audio"}
                  className="rounded-lg bg-black/50 p-1.5 text-white/80 hover:bg-white/20 hover:text-white"
                >
                  <Headphones className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void takeScreenshot()}
                  title={isAr ? "لقطة شاشة" : "Screenshot"}
                  className="rounded-lg bg-black/50 p-1.5 text-white/80 hover:bg-white/20 hover:text-white"
                >
                  <Camera className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => subInputRef.current?.click()}
                  title={isAr ? "إضافة ترجمة SRT/VTT" : "Load SRT/VTT subtitle"}
                  className={`rounded-lg p-1.5 ${
                    subtitlesOn && video.subtitleUrl
                      ? "bg-sky-500/40 text-white"
                      : "bg-black/50 text-white/80 hover:bg-white/20"
                  }`}
                >
                  <Subtitles className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => updatePlayback({ videoRotation: (playback.videoRotation + 90) % 360 }, true)}
                  title={isAr ? "تدوير 90°" : "Rotate 90°"}
                  className="rounded-lg bg-black/50 p-1.5 text-white/80 hover:bg-white/20"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => updatePlayback({ videoMirror: !playback.videoMirror }, true)}
                  title={isAr ? "عكس أفقي" : "Mirror flip"}
                  className={`rounded-lg p-1.5 ${playback.videoMirror ? "bg-sky-500/40 text-white" : "bg-black/50 text-white/80 hover:bg-white/20"}`}
                >
                  <FlipHorizontal className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLocked(true)}
                  title={isAr ? "قفل الشاشة" : "Screen Lock"}
                  className="rounded-lg bg-black/50 p-1.5 text-white/80 hover:bg-white/20"
                >
                  <Lock className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Center Big Play Button when paused */}
          {!playing && src && (
            <div className="flex items-center justify-center">
              <button
                data-controls
                type="button"
                onClick={togglePlay}
                className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-black shadow-2xl transition-transform hover:scale-110 active:scale-95"
              >
                <Play className="h-6 w-6 ml-0.5" />
              </button>
            </div>
          )}

          {/* Bottom Scrubber & Toolbar */}
          <div data-controls className="pointer-events-auto p-3 sm:p-4 space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-mono text-white/90 tabular-nums">{formatDuration(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.1}
                value={currentTime}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCurrentTime(val);
                  if (videoRef.current) videoRef.current.currentTime = val;
                }}
                className="flex-1 studio-range"
              />
              <span className="text-[11px] font-mono text-white/90 tabular-nums">{formatDuration(duration)}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="rounded-full bg-white p-2 text-black hover:bg-white/90"
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => seekBy(-10)}
                  className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-mono text-white hover:bg-white/20"
                >
                  -10s
                </button>
                <button
                  type="button"
                  onClick={() => seekBy(10)}
                  className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-mono text-white hover:bg-white/20"
                >
                  +10s
                </button>

                {!compact && (
                  <div className="hidden sm:flex items-center gap-1.5 ms-2">
                    <button
                      type="button"
                      onClick={() => setVVol({ ...vVol, muted: !vVol.muted })}
                      className="text-white/85 hover:text-white"
                    >
                      {vVol.muted || vVol.volume === 0 ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={vVol.muted ? 0 : vVol.volume}
                      onChange={(e) =>
                        setVVol({ volume: Number(e.target.value), muted: Number(e.target.value) === 0 })
                      }
                      className="w-20 studio-range"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {!compact && (
                  <>
                    <button
                      type="button"
                      onClick={handleAbToggle}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-mono ${
                        abStart !== null ? "bg-amber-500/30 text-amber-200" : "bg-white/10 text-white/80 hover:bg-white/20"
                      }`}
                    >
                      <Repeat className="h-3 w-3" />
                      {abEnd !== null ? "A-B" : abStart !== null ? "A→?" : "A-B"}
                    </button>
                    <button
                      type="button"
                      onClick={cycleAspect}
                      className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-mono uppercase text-white/85 hover:bg-white/20"
                    >
                      {playback.videoAspect}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const idx = SPEED_CYCLE.indexOf(playback.playbackRate);
                        updatePlayback({ playbackRate: SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length] }, true);
                      }}
                      className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-mono text-white/85 hover:bg-white/20"
                    >
                      {playback.playbackRate}x
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                      className="hidden md:flex rounded-lg bg-white/10 p-1.5 text-white/80 hover:bg-white/20"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      className="hidden md:flex rounded-lg bg-white/10 p-1.5 text-white/80 hover:bg-white/20"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWindow("mini-video", video.title)}
                      title={isAr ? "نافذة عائمة داخل التطبيق" : "Floating window"}
                      className="rounded-lg bg-white/10 p-1.5 text-white/80 hover:bg-white/20"
                    >
                      <AppWindow className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePiP()}
                      title="Picture-in-Picture"
                      className="rounded-lg bg-white/10 p-1.5 text-white/80 hover:bg-white/20"
                    >
                      <PictureInPicture2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="rounded-lg bg-white/10 p-1.5 text-white/85 hover:bg-white/20"
                >
                  {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            await uploadMediaSubtitle(video.id, f);
            setSubtitlesOn(true);
          }
          e.target.value = "";
        }}
      />
    </div>
  );
}
