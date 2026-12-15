"use client";

import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward, Shuffle, Repeat } from "lucide-react";
import { THEMES, type PaletteDef, type ThemeDef } from "@/lib/themes";
import { HazeStage } from "@/components/music-player/haze/haze-host";
import type { PlayerApi } from "@/components/music-player/haze/usePlayer";
import type { Skin } from "@/components/music-player/haze/types";
import { SkinnedVideoPlayer } from "@/components/video/skinned-video-player";

/** صورة غلاف توضيحية (SVG) للمعاينات فقط. */
export const DEMO_COVER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#f472b6'/><stop offset='.5' stop-color='#8b5cf6'/><stop offset='1' stop-color='#22d3ee'/></linearGradient></defs><rect width='200' height='200' fill='url(#g)'/><circle cx='100' cy='100' r='52' fill='rgba(0,0,0,.25)'/><circle cx='100' cy='100' r='10' fill='#fff'/></svg>`
  );

/** معاينة حقيقية لشاشة مشغل الموسيقى بهذا الثيم (تُرسم بنفس CSS الفعلي للثيم). */
export function MusicScreenMock({ theme, accent, accent2, playing = true }: { theme: string; accent?: string; accent2?: string; playing?: boolean }) {
  const def = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  const a1 = accent ?? def.accent;
  const a2 = accent2 ?? a1;
  return (
    <div data-theme={theme} className="theme-mock relative h-full w-full overflow-hidden" style={{ background: def.bg, color: def.fg }}>
      <div className="flex h-full flex-col items-center justify-center gap-2 p-3">
        <div className="relative aspect-square w-[46%] overflow-hidden rounded-2xl border border-white/20 shadow-lg" style={{ background: `linear-gradient(135deg, ${a1}, ${a2})` }}>
          {theme === "vinyl" && <div className="absolute inset-[8%] rounded-full bg-black/70" style={{ boxShadow: "inset 0 0 0 6px #111, inset 0 0 0 9px #333" }}><div className="absolute inset-[38%] rounded-full" style={{ background: a1 }} /></div>}
          {theme !== "vinyl" && <div className="absolute inset-0 grid place-items-center"><div className="h-6 w-6 rounded-full bg-black/30" /><div className="absolute h-2 w-2 rounded-full bg-white" /></div>}
        </div>
        <div className="w-[78%] space-y-1 text-center">
          <div className="mx-auto h-1.5 w-2/3 rounded-full" style={{ background: def.fg, opacity: 0.85 }} />
          <div className="mx-auto h-1 w-1/3 rounded-full" style={{ background: def.fg, opacity: 0.4 }} />
        </div>
        <div className="h-1.5 w-[78%] overflow-hidden rounded-full bg-white/15"><div className="h-full w-[42%] rounded-full" style={{ background: `linear-gradient(90deg, ${a1}, ${a2})` }} /></div>
        <div className="flex items-center gap-2.5" style={{ color: def.fg }}>
          <Shuffle className="h-2.5 w-2.5 opacity-50" /><SkipBack className="h-3 w-3" />
          <span className="grid h-7 w-7 place-items-center rounded-full" style={{ background: a1, color: "#000" }}>{playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}</span>
          <SkipForward className="h-3 w-3" /><Repeat className="h-2.5 w-2.5 opacity-50" />
        </div>
      </div>
      {theme === "terminal" && <div className="pointer-events-none absolute inset-0 opacity-30" style={{ background: "repeating-linear-gradient(0deg, rgba(0,0,0,.5) 0 1px, transparent 1px 3px)" }} />}
      {theme === "noir" && <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-black" />}
      {theme === "noir" && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-black" />}
      {theme === "cyber" && <div className="pointer-events-none absolute inset-1 border border-cyan-400/40" style={{ clipPath: "polygon(0 8px,8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%)" }} />}
    </div>
  );
}

export function ThemeCardPreview({ theme }: { theme: ThemeDef }) {
  return <MusicScreenMock theme={theme.id} />;
}

export function PaletteCardPreview({ palette, theme }: { palette: PaletteDef; theme: string }) {
  return <MusicScreenMock theme={theme} accent={palette.c[1]} accent2={palette.c[3]} />;
}

const DEMO_API: PlayerApi = {
  current: { id: "demo", title: "Midnight Drive", artist: "USE PLAYER", album: "Demo", cover: DEMO_COVER, duration: 214, liked: false },
  duration: 214, eq: [0, 0, 0, 0, 0], loading: false, next: () => {}, prev: () => {}, playing: true, repeat: "off", seek: () => {}, seekBy: () => {},
  setCover: async () => {}, shuffle: false, time: 84, toggle: () => {}, toggleLike: () => {}, toggleRepeat: () => {}, toggleShuffle: () => {}, updateTrack: () => {},
};

function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setSeen(true), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** معاينة حقيقية: نفس مكوّن قالب Haze الأصلي مصغّراً. */
export function HazePreview({ skin }: { skin: Skin }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.max(0.15, el.clientWidth / 430)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      {seen && (
        <div style={{ width: 430, height: 700, transform: `scale(${scale})`, transformOrigin: "top left", position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
          <HazeStage skin={skin} api={DEMO_API} layout="stacked" compact />
        </div>
      )}
    </div>
  );
}

export function ClassicMusicPreview() {
  return <MusicScreenMock theme="obsidian" />;
}

/** معاينة حقيقية لقالب فيديو: يُعرض القالب الأصلي نفسه داخل إطار مصغّر. */
export function VideoSkinPreview({ skinId }: { skinId: string }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className="h-full w-full bg-black">
      {seen && <SkinnedVideoPlayer skinId={skinId} preview />}
    </div>
  );
}
