"use client";

/**
 * قوالب Haze (الأصلية حرفياً من مستودع القوالب) مربوطة بمحرك التشغيل الحالي للتطبيق.
 * نستخدم الشكل والمكوّنات كما هي، والمحرك هو محرك USE PLAYER.
 */

import React, { useMemo } from "react";
import { toast } from "sonner";
import { useMediaStore } from "@/store/use-media-store";
import { assetUrl } from "@/lib/skin-loader";
import { Player } from "./Player";
import type { PlayerApi } from "./usePlayer";
import type { Skin, Track } from "./types";
import "./player.css";

const BLANK: Track = { id: "none", title: "لا يوجد مقطع", artist: "—", album: "", cover: "", duration: 0, liked: false };

export function useHazeApi(): PlayerApi {
  const s = useMediaStore();
  const active = s.media.find((m) => !m.isTrashed && m.id === s.playback.activeMediaId) ?? null;
  return useMemo<PlayerApi>(
    () => ({
      current: active
        ? { id: active.id, title: active.title, artist: active.artist || "—", album: active.album, cover: active.coverUrl || "", duration: active.durationSec, liked: active.isFavorite, src: undefined }
        : BLANK,
      duration: s.liveDurationSec || active?.durationSec || 0,
      eq: s.playback.eqBands.slice(0, 5),
      loading: false,
      next: () => void s.playNext(),
      prev: () => void s.playPrev(),
      playing: s.playback.isPlaying,
      repeat: s.playback.repeatMode === "one" ? "one" : s.playback.repeatMode === "all" ? "all" : "off",
      seek: (t) => s.requestSeek(t),
      seekBy: (d) => s.requestSeek(Math.max(0, s.liveTimeSec + d)),
      setCover: async (id, file) => {
        await s.uploadMediaCover(id, file);
      },
      shuffle: s.playback.shuffle,
      time: s.liveTimeSec,
      toggle: () => s.togglePlayPause(),
      toggleLike: (id) => {
        const m = s.media.find((x) => x.id === id);
        if (m) void s.toggleFavorite(m);
      },
      toggleRepeat: (mode) => {
        if (!mode) return s.cycleRepeatMode();
        s.updatePlayback({ repeatMode: s.playback.repeatMode === mode ? "off" : mode }, true);
      },
      toggleShuffle: () => s.toggleShuffle(),
      updateTrack: (id, patch) => {
        void s.updateMedia(id, { ...(patch.title !== undefined ? { title: patch.title || "—" } : {}), ...(patch.artist !== undefined ? { artist: patch.artist } : {}), ...(patch.album !== undefined ? { album: patch.album } : {}) });
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, s.liveTimeSec, s.liveDurationSec, s.playback.isPlaying, s.playback.repeatMode, s.playback.shuffle, s.playback.eqBands, s.media]
  );
}

export function HazeStage({ skin, layout = "stacked", api, compact }: { skin: Skin; layout?: "stacked" | "wide" | "compact"; api: PlayerApi; compact?: boolean }) {
  const setActiveTab = useMediaStore((s) => s.setActiveTab);
  const setImportModalOpen = useMediaStore((s) => s.setImportModalOpen);
  const wall = skin === "soft-light" ? null : skin.endsWith("light") ? assetUrl("skins/haze/wall-light.jpg") : assetUrl("skins/haze/wall-dark.jpg");
  return (
    <div
      className="stage"
      data-skin={skin}
      data-layout={layout}
      style={{
        backgroundImage: wall ? `url("${wall}")` : undefined,
        minHeight: compact ? 0 : "calc(100dvh - 190px)",
        borderRadius: 28,
        padding: compact ? "16px 10px" : "28px 14px 40px",
      }}
    >
      <Player
        p={api}
        layout={layout}
        panel={null}
        onQueue={() => setActiveTab("songs")}
        onEq={() => setActiveTab("equalizer")}
        onAdd={() => setImportModalOpen(true)}
        onShare={() => {
          void navigator.clipboard?.writeText(`${api.current.title} — ${api.current.artist}`);
          toast.success("تم نسخ اسم المقطع");
        }}
        onNotify={(m) => toast(m)}
      />
    </div>
  );
}

export function HazeHost({ skin }: { skin: Skin }) {
  const api = useHazeApi();
  const [wide, setWide] = React.useState(false);
  React.useEffect(() => {
    const on = () => setWide(window.innerWidth >= 1100);
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return <HazeStage skin={skin} api={api} layout={wide ? "wide" : "stacked"} />;
}
