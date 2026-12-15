"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Film, Minus, Sliders, X } from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { PolarAiView } from "@/components/polar/polar-ai-view";
import { EqualizerStudio } from "@/components/equalizer/equalizer-studio";
import { ProVideoPlayer } from "@/components/video/pro-video-player";
import { SnowflakeIcon } from "@/components/icons/snowflake-icon";

export function FloatingWindowsLayer() {
  const { playback, media, closeWindow, minimizeWindow } = useMediaStore();
  const isAr = playback.language === "ar";
  const visibleWindows = playback.openWindows.filter((w) => !w.minimized);
  const activeVideo =
    media.find((m) => !m.isTrashed && m.id === playback.activeVideoId) ||
    media.find((m) => !m.isTrashed && m.category === "video") ||
    null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden">
      <AnimatePresence>
        {visibleWindows.map((win, idx) => (
          <motion.div
            key={win.id}
            drag
            dragMomentum={false}
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            style={{
              right: isAr ? 20 + idx * 28 : undefined,
              left: !isAr ? 20 + idx * 28 : undefined,
              bottom: 92 + idx * 20,
              width: win.type === "mini-video" ? "min(390px, calc(100vw - 24px))" : "min(380px, calc(100vw - 24px))",
              height: win.type === "mini-video" ? 255 : 440,
            }}
            className="pointer-events-auto fixed flex flex-col overflow-hidden rounded-2xl border border-white/18 bg-[#18181b]/95 shadow-[0_24px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
          >
            {/* Draggable Window Titlebar */}
            <div className="flex cursor-grab active:cursor-grabbing items-center justify-between border-b border-white/10 bg-white/[0.04] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                {win.type === "ai-chat" && <SnowflakeIcon className="h-3.5 w-3.5 text-sky-400 shrink-0" />}
                {win.type === "equalizer" && <Sliders className="h-3.5 w-3.5 text-purple-400 shrink-0" />}
                {win.type === "mini-video" && <Film className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                <span className="truncate text-xs font-semibold text-white">{win.title}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => minimizeWindow(win.id)}
                  className="rounded-md p-1 text-white/60 hover:bg-white/10 hover:text-white"
                  title={isAr ? "تصغير للتاسك بار" : "Minimize to taskbar"}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => closeWindow(win.id)}
                  className="rounded-md p-1 text-white/60 hover:bg-red-500/20 hover:text-red-300"
                  title={isAr ? "إغلاق" : "Close"}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden" onPointerDown={(e) => e.stopPropagation()}>
              {win.type === "ai-chat" && <PolarAiView compact />}
              {win.type === "equalizer" && <EqualizerStudio compact />}
              {win.type === "mini-video" &&
                (activeVideo ? (
                  <ProVideoPlayer video={activeVideo} compact />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-white/50 p-4 text-center">
                    {isAr ? "استورد أو اختر فيديو لتشغيله في النافذة العائمة" : "Select a video to play in floating mode"}
                  </div>
                ))}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
