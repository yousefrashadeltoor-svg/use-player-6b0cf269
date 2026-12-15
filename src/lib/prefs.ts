"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { PALETTES, findPalette } from "@/lib/themes";

export interface Prefs {
  theme: string;
  palette: string;
  dynamicPalette: boolean; // لون مستخرج من غلاف الملف
  customMix: string[] | null; // ميكس مخصص (4 ألوان)
  savedMixes: Array<{ id: string; name: string; colors: string[] }>;
  musicTemplate: string;
  videoSkin: string;
  animations: "full" | "reduced" | "off";
  reduceMotionAuto: boolean;
  density: "comfortable" | "compact";
  fontScale: number;
  highContrast: boolean;
  visualizer: "bars" | "wave" | "spectrum" | "rings" | "off";
  discSpin: boolean;
  progressStyle: "line" | "thick" | "dots" | "wave";
  bgMode: "static" | "cover" | "animated";
  gestures: { seek: boolean; volume: boolean; brightness: boolean; doubleTap: boolean; panel: boolean };
  doubleTapSeconds: number;
  importDest: "idb" | "opfs" | "link";
  concurrentImport: number;
  aiThinking: boolean;
  aiTone: "auto" | "egyptian" | "msa" | "english";
  autoResumeVideoMusic: boolean;
  miniPos: { player: { x: number; y: number } | null; ai: { x: number; y: number } | null };
  offlineBannerSeen: boolean;
}

const DEFAULTS: Prefs = {
  theme: "obsidian",
  palette: "sky",
  dynamicPalette: false,
  customMix: null,
  savedMixes: [],
  musicTemplate: "classic",
  videoSkin: "pro",
  animations: "full",
  reduceMotionAuto: true,
  density: "comfortable",
  fontScale: 1,
  highContrast: false,
  visualizer: "bars",
  discSpin: true,
  progressStyle: "line",
  bgMode: "static",
  gestures: { seek: true, volume: true, brightness: true, doubleTap: true, panel: true },
  doubleTapSeconds: 10,
  importDest: "idb",
  concurrentImport: 3,
  aiThinking: false,
  aiTone: "auto",
  autoResumeVideoMusic: false,
  miniPos: { player: null, ai: null },
  offlineBannerSeen: false,
};

interface PrefsStore extends Prefs {
  set: (patch: Partial<Prefs>) => void;
  reset: () => void;
}

export const usePrefs = create<PrefsStore>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      set: (patch) => set(patch),
      reset: () => set({ ...DEFAULTS }),
    }),
    { name: "use-player-prefs-v2", version: 2 }
  )
);

/** يطبّق الثيم والألوان على <html> مباشرة عبر متغيرات CSS. */
export function applyPrefsToDocument(p: Prefs, dynamicColor?: string | null) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = p.theme;
  root.dataset.anim = p.animations;
  root.dataset.density = p.density;
  root.dataset.contrast = p.highContrast ? "high" : "normal";
  root.style.setProperty("--font-scale", String(p.fontScale));
  let c = findPalette(p.palette).c;
  if (p.customMix && p.customMix.length >= 4) c = [p.customMix[0], p.customMix[1], p.customMix[2], p.customMix[3]];
  if (p.dynamicPalette && dynamicColor) c = [dynamicColor, dynamicColor, dynamicColor, dynamicColor];
  root.style.setProperty("--color-sky-300", c[0]);
  root.style.setProperty("--color-sky-400", c[1]);
  root.style.setProperty("--color-sky-500", c[2]);
  root.style.setProperty("--color-sky-600", c[3]);
  root.style.setProperty("--accent", c[1]);
  root.style.setProperty("--accent-2", c[3]);
}

export { PALETTES };
