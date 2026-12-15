"use client";

import React from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Maximize2, Star } from "lucide-react";
import { clamp, useShortcuts } from "@/hooks/use-shortcut";
import type { MediaFileItem } from "@/lib/types";
import { formatBytes } from "@/lib/utils";

/**
 * Literal 3D Infinite Scrolling Stacked Card Viewer from `Infinite Scrolling Images/components/time-machine.tsx`
 * bound dynamically to the user's real imported/linked image files.
 */

const FRAME_OFFSET = -30;
const FRAMES_VISIBLE_LENGTH = 3;
const SCROLL_THRESHOLD = 40;
const BUFFER_SIZE = 8;

interface TimeMachineProps {
  items: MediaFileItem[];
  resolvedUrls: Record<string, string>;
  onOpenLightbox: (item: MediaFileItem) => void;
  onToggleFavorite: (item: MediaFileItem) => void;
  lang: "ar" | "en";
}

export function TimeMachine({
  items,
  resolvedUrls,
  onOpenLightbox,
  onToggleFavorite,
  lang,
}: TimeMachineProps) {
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const scrollAccumulator = React.useRef(0);
  const lastUpdateTime = React.useRef(Date.now());
  const touchStartY = React.useRef(0);

  const count = items.length;

  const getVisibleCards = React.useCallback(() => {
    if (count === 0) return [];
    const start = currentIndex - BUFFER_SIZE;
    const end = currentIndex + FRAMES_VISIBLE_LENGTH + BUFFER_SIZE;
    const cards = [];
    for (let i = start; i <= end; i++) {
      cards.push({
        index: i,
        imageIndex: ((i % count) + count) % count,
      });
    }
    return cards;
  }, [currentIndex, count]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container || count <= 1) return;

    const MIN_UPDATE_INTERVAL = 75;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      scrollAccumulator.current += e.deltaY;
      const now = Date.now();
      if (Math.abs(scrollAccumulator.current) >= SCROLL_THRESHOLD) {
        if (now - lastUpdateTime.current >= MIN_UPDATE_INTERVAL) {
          const delta = scrollAccumulator.current > 0 ? 1 : -1;
          setCurrentIndex((prev) => prev + delta);
          scrollAccumulator.current = 0;
          lastUpdateTime.current = now;
        }
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      touchStartY.current = e.touches[0].clientY;
    };

    const handleTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const touchY = e.touches[0].clientY;
      const deltaY = touchStartY.current - touchY;
      touchStartY.current = touchY;
      scrollAccumulator.current += deltaY;
      const now = Date.now();
      if (Math.abs(scrollAccumulator.current) >= SCROLL_THRESHOLD) {
        if (now - lastUpdateTime.current >= MIN_UPDATE_INTERVAL) {
          const delta = scrollAccumulator.current > 0 ? 1 : -1;
          setCurrentIndex((prev) => prev + delta);
          scrollAccumulator.current = 0;
          lastUpdateTime.current = now;
        }
      }
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    container.addEventListener("touchstart", handleTouchStart, { passive: false });
    container.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      container.removeEventListener("wheel", handleWheel);
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
    };
  }, [count]);

  useShortcuts(
    {
      ArrowRight: () => count > 1 && setCurrentIndex((prev) => prev + 1),
      ArrowLeft: () => count > 1 && setCurrentIndex((prev) => prev - 1),
    },
    count > 1
  );

  if (count === 0) return null;

  const activeNormalizedIndex = ((currentIndex % count) + count) % count;
  const activeItem = items[activeNormalizedIndex];
  const visibleCards = getVisibleCards();

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[calc(100vh-250px)] min-h-[380px] max-h-[720px] flex flex-col items-center justify-center overflow-hidden rounded-3xl bg-[#09090b] border border-white/[0.06]"
    >
      {/* Subtle radial backlight */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(255,255,255,0.06),transparent_65%)]" />

      <div className="relative w-full h-full flex items-center justify-center pt-10">
        {visibleCards.map((card) => {
          const offsetIndex = card.index - currentIndex;
          const blur = currentIndex > card.index ? 2 : 0;
          const opacity = currentIndex > card.index ? 0 : offsetIndex > 5 ? 0 : 1;
          const scale = clamp(1 - offsetIndex * 0.08, [0.08, 2]);
          const y = clamp(offsetIndex * FRAME_OFFSET, [
            FRAME_OFFSET * FRAMES_VISIBLE_LENGTH,
            Number.POSITIVE_INFINITY,
          ]);
          const item = items[card.imageIndex];
          const src = resolvedUrls[item.id] || item.coverUrl || "";
          const isFront = offsetIndex === 0;

          return (
            <motion.div
              key={card.index}
              className="group absolute w-[86%] max-w-[780px] aspect-[16/9] bg-black rounded-xl overflow-hidden shadow-2xl border border-white/10 cursor-pointer"
              initial={false}
              animate={{
                y,
                scale,
                transition: {
                  type: "spring",
                  stiffness: 250,
                  damping: 20,
                  mass: 0.5,
                },
              }}
              style={{
                willChange: "opacity, filter, transform",
                filter: `blur(${blur}px)`,
                opacity,
                transitionProperty: "opacity, filter",
                transitionDuration: "200ms",
                transitionTimingFunction: "ease-in-out",
                zIndex: 500 - offsetIndex,
                pointerEvents: isFront ? "auto" : "none",
              }}
              onClick={() => isFront && onOpenLightbox(item)}
            >
              {src ? (
                <img
                  alt={item.title}
                  src={src}
                  className="object-cover w-full h-full select-none"
                  draggable={false}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-neutral-900 text-sm text-white/50">
                  {item.title}
                </div>
              )}

              {isFront && (
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 opacity-90 group-hover:opacity-100 transition-opacity">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-white/65">
                      {item.width && item.height ? `${item.width}×${item.height} · ` : ""}
                      {formatBytes(item.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item);
                      }}
                      className="rounded-full bg-black/50 p-2 text-white/80 backdrop-blur-md hover:bg-black/75 hover:text-white"
                    >
                      <Star className={`h-4 w-4 ${item.isFavorite ? "fill-amber-400 text-amber-400" : ""}`} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenLightbox(item);
                      }}
                      className="rounded-full bg-black/50 p-2 text-white/80 backdrop-blur-md hover:bg-black/75 hover:text-white"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Bottom sleek HUD pill */}
      <div className="absolute bottom-4 left-1/2 z-[600] -translate-x-1/2 flex items-center gap-3 rounded-full border border-white/15 bg-black/65 px-4 py-1.5 backdrop-blur-xl text-xs text-white/80">
        <button
          type="button"
          onClick={() => setCurrentIndex((p) => p - 1)}
          className="rounded-full p-1 hover:bg-white/10"
          aria-label="Previous image"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="tabular-nums font-medium">
          {activeNormalizedIndex + 1} / {count}
        </span>
        <span className="hidden sm:inline text-white/45">·</span>
        <span className="hidden sm:inline max-w-[180px] truncate text-white/70">{activeItem.title}</span>
        <span className="hidden md:inline text-white/40">
          ({lang === "ar" ? "مرر بالعجلة أو اللمس" : "Scroll or swipe"})
        </span>
        <button
          type="button"
          onClick={() => setCurrentIndex((p) => p + 1)}
          className="rounded-full p-1 hover:bg-white/10"
          aria-label="Next image"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
