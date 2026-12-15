"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { FastAverageColor } from "fast-average-color";
import { useMediaStore } from "@/store/use-media-store";
import { audioDsp } from "@/lib/audio-engine";

const fac = new FastAverageColor();

export function GlobalAudioEngine() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const lastPersistRef = useRef<number>(0);
  const restoredPositionRef = useRef<boolean>(false);

  const activeAudioUrl = useMediaStore((s) => s.activeAudioUrl);
  const playback = useMediaStore((s) => s.playback);
  const seekRequestSec = useMediaStore((s) => s.seekRequestSec);
  const media = useMediaStore((s) => s.media);

  const activeTrack = media.find((m) => m.id === playback.activeMediaId && !m.isTrashed) || null;

  // Load new source URL
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (!activeAudioUrl) {
      el.pause();
      el.removeAttribute("src");
      return;
    }
    if (el.src !== activeAudioUrl && !el.src.endsWith(activeAudioUrl)) {
      el.src = activeAudioUrl;
      restoredPositionRef.current = false;
      el.load();
    }
  }, [activeAudioUrl]);

  // Sync play / pause
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !activeAudioUrl) return;
    if (playback.isPlaying) {
      audioDsp.attachElement(el);
      audioDsp.resume();
      el.play().catch(() => {
        useMediaStore.getState().updatePlayback({ isPlaying: false }, false);
      });
    } else {
      el.pause();
    }
  }, [playback.isPlaying, activeAudioUrl]);

  // Sync volume & playback rate
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = playback.isMuted ? 0 : Math.max(0, Math.min(1, playback.volume));
    el.playbackRate = playback.playbackRate || 1;
  }, [playback.volume, playback.isMuted, playback.playbackRate]);

  // Handle imperative seek requests
  useEffect(() => {
    if (seekRequestSec === null) return;
    const el = audioRef.current;
    if (el && Number.isFinite(seekRequestSec)) {
      try {
        el.currentTime = Math.max(0, Math.min(el.duration || seekRequestSec, seekRequestSec));
        useMediaStore.getState().setLiveTime(el.currentTime);
        useMediaStore.getState().updatePlayback({ currentPositionSec: el.currentTime }, false);
      } catch {
        // ignore before metadata
      }
    }
    useMediaStore.getState().clearSeekRequest();
  }, [seekRequestSec]);

  // Extract dominant color from active track's cover for Galaxy Edge Lighting
  useEffect(() => {
    if (!activeTrack?.coverUrl || activeTrack.dominantColor !== "#38bdf8") return;
    let cancelled = false;
    fac
      .getColorAsync(activeTrack.coverUrl, { crossOrigin: "anonymous" })
      .then((color) => {
        if (!cancelled && color?.hex && color.hex !== activeTrack.dominantColor) {
          fetch(`/api/media/${encodeURIComponent(activeTrack.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ dominantColor: color.hex }),
          }).catch(() => {});
          useMediaStore.setState((s) => ({
            media: s.media.map((m) => (m.id === activeTrack.id ? { ...m, dominantColor: color.hex } : m)),
          }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeTrack?.id, activeTrack?.coverUrl, activeTrack?.dominantColor]);

  // OS-level Media Session API (lock-screen controls & hardware media keys)
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !activeTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: activeTrack.title,
        artist: activeTrack.artist || "MusicBox OS",
        album: activeTrack.album || "",
        artwork: activeTrack.coverUrl ? [{ src: activeTrack.coverUrl, sizes: "512x512" }] : [],
      });
      navigator.mediaSession.setActionHandler("play", () => useMediaStore.getState().updatePlayback({ isPlaying: true }, true));
      navigator.mediaSession.setActionHandler("pause", () => useMediaStore.getState().updatePlayback({ isPlaying: false }, true));
      navigator.mediaSession.setActionHandler("previoustrack", () => void useMediaStore.getState().playPrev());
      navigator.mediaSession.setActionHandler("nexttrack", () => void useMediaStore.getState().playNext());
      navigator.mediaSession.setActionHandler("seekbackward", () => {
        const t = useMediaStore.getState().liveTimeSec;
        useMediaStore.getState().requestSeek(Math.max(0, t - 10));
      });
      navigator.mediaSession.setActionHandler("seekforward", () => {
        const t = useMediaStore.getState().liveTimeSec;
        useMediaStore.getState().requestSeek(t + 10);
      });
    } catch {
      // ignore unsupported handlers
    }
  }, [activeTrack]);

  // Persistent Sleep Timer live tick watcher (UTC timestamp backed by PostgreSQL!)
  useEffect(() => {
    if (playback.sleepTimerMode !== "duration" || !playback.sleepTimerEndsAt) return;
    const id = setInterval(() => {
      const s = useMediaStore.getState();
      if (s.playback.sleepTimerMode === "duration" && s.playback.sleepTimerEndsAt && Date.now() >= s.playback.sleepTimerEndsAt) {
        s.updatePlayback(
          {
            isPlaying: false,
            sleepTimerMode: "none",
            sleepTimerEndsAt: null,
            sleepTimerDurationMin: 0,
          },
          true
        );
        audioRef.current?.pause();
        toast.info(
          s.playback.language === "ar"
            ? "انتهى مؤقت النوم وتم إيقاف التشغيل تلقائياً."
            : "Sleep timer ended — playback stopped."
        );
      }
    }, 1000);
    return () => clearInterval(id);
  }, [playback.sleepTimerMode, playback.sleepTimerEndsAt]);

  // Global keyboard shortcuts (Space, M) + save position on tab close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        useMediaStore.getState().togglePlayPause();
      } else if (e.key.toLowerCase() === "m") {
        const s = useMediaStore.getState();
        s.updatePlayback({ isMuted: !s.playback.isMuted }, true);
      }
    };

    const onVisibility = () => {
      const el = audioRef.current;
      const s = useMediaStore.getState();
      if (el && s.playback.activeMediaId && el.currentTime > 0) {
        s.updatePlayback({ currentPositionSec: el.currentTime }, true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("beforeunload", onVisibility);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("beforeunload", onVisibility);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Cross-tab BroadcastChannel sync
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("musicbox_os_sync");
    ch.onmessage = (ev) => {
      if (ev.data?.type === "PLAYBACK_PATCH" && ev.data.patch) {
        const patch = ev.data.patch as Record<string, unknown>;
        if (patch.sleepTimerMode !== undefined || patch.repeatMode !== undefined || patch.shuffle !== undefined) {
          useMediaStore.setState((s) => ({
            playback: { ...s.playback, ...patch },
          }));
        }
      }
    };
    return () => ch.close();
  }, []);

  return (
    <audio
      ref={audioRef}
      preload="metadata"
      crossOrigin="anonymous"
      className="hidden"
      onLoadedMetadata={(e) => {
        const el = e.currentTarget;
        const s = useMediaStore.getState();
        if (Number.isFinite(el.duration) && el.duration > 0) {
          s.setLiveTime(el.currentTime, el.duration);
          if (activeTrack && (!activeTrack.durationSec || activeTrack.durationSec === 0)) {
            fetch(`/api/media/${encodeURIComponent(activeTrack.id)}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ durationSec: el.duration }),
            }).catch(() => {});
          }
        }
        if (!restoredPositionRef.current && s.liveTimeSec > 1 && s.liveTimeSec < (el.duration || Infinity) - 1) {
          el.currentTime = s.liveTimeSec;
          restoredPositionRef.current = true;
        }
        if (s.playback.isPlaying) {
          audioDsp.attachElement(el);
          el.play().catch(() => {});
        }
      }}
      onTimeUpdate={(e) => {
        const el = e.currentTarget;
        const s = useMediaStore.getState();
        const t = el.currentTime;
        s.setLiveTime(t, el.duration);

        // A-B loop repeat
        if (
          s.playback.repeatMode === "ab" &&
          s.playback.abStartSec !== null &&
          s.playback.abEndSec !== null &&
          t >= s.playback.abEndSec
        ) {
          el.currentTime = s.playback.abStartSec;
          return;
        }

        // Persist playback timestamp every 5 seconds
        const now = Date.now();
        if (now - lastPersistRef.current > 5000 && s.playback.activeMediaId) {
          lastPersistRef.current = now;
          s.updatePlayback({ currentPositionSec: t }, false);
        }
      }}
      onEnded={(e) => {
        const s = useMediaStore.getState();
        if (s.playback.sleepTimerMode === "end_of_track") {
          s.updatePlayback({ isPlaying: false, sleepTimerMode: "none", sleepTimerEndsAt: null }, true);
          toast.info(s.playback.language === "ar" ? "توقف التشغيل بنهاية المقطع (مؤقت النوم)" : "Stopped at end of track");
          return;
        }
        if (s.playback.repeatMode === "one") {
          e.currentTarget.currentTime = 0;
          void e.currentTarget.play();
          return;
        }
        const queue = s.playback.queueIds;
        const idx = queue.indexOf(s.playback.activeMediaId || "");
        if (s.playback.repeatMode === "all" || s.playback.shuffle || (idx >= 0 && idx < queue.length - 1)) {
          void s.playNext();
        } else {
          s.updatePlayback({ isPlaying: false, currentPositionSec: 0 }, true);
        }
      }}
    />
  );
}
