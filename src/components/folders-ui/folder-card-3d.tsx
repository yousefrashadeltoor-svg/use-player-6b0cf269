"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  FileText,
  Film,
  Folder,
  HardDrive,
  Image as ImageIcon,
  ListMusic,
  MoreVertical,
  Music2,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { SlotNumber } from "./slot-number";
import { Sparkles } from "./sparkles";
import { formatShortDate } from "@/lib/utils";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export interface FolderCard3DProps {
  id: string;
  title: string;
  count: number;
  countLabel: string;
  images: string[];
  updatedAt: string;
  lang: "ar" | "en";
  categoryHint?: string;
  color?: string;
  badge?: string | null;
  isSystem?: boolean;
  isGenerating?: boolean;
  progress?: number;
  onClick?: () => void;
  onRename?: () => void;
  onDelete?: () => void;
  onImport?: () => void;
}

function FallbackCardIcon({ hint }: { hint?: string }) {
  switch (hint) {
    case "audio":
      return <Music2 className="h-6 w-6 text-sky-300/70" />;
    case "video":
      return <Film className="h-6 w-6 text-purple-300/70" />;
    case "image":
      return <ImageIcon className="h-6 w-6 text-emerald-300/70" />;
    case "document":
      return <FileText className="h-6 w-6 text-amber-300/70" />;
    case "playlist":
      return <ListMusic className="h-6 w-6 text-sky-300/70" />;
    case "local-handle":
      return <HardDrive className="h-6 w-6 text-emerald-300/70" />;
    default:
      return <Folder className="h-6 w-6 text-white/50" />;
  }
}

export function FolderCard3D({
  title,
  count,
  countLabel,
  images,
  updatedAt,
  lang,
  categoryHint = "all",
  color = "#38bdf8",
  badge,
  isSystem = false,
  isGenerating = false,
  progress = 0,
  onClick,
  onRename,
  onDelete,
  onImport,
}: FolderCard3DProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const isActive = (isHovered || isMenuOpen) && !isGenerating;

  // Exact 5-card fan spread from Folders UI (`hooks.ts`), zoom-safe proportions
  const imagePositions = useMemo(() => {
    const total = 5;
    const totalSpread = 136;
    const step = totalSpread / (total - 1);
    const startX = -totalSpread / 2;
    return Array.from({ length: total }, (_, i) => {
      const x = startX + step * i;
      const normalizedPos = (i / (total - 1)) * 2 - 1;
      const rotate = normalizedPos * 10;
      return { x, rotate };
    });
  }, []);

  const hasUserImages = images.length > 0;
  const formattedDate = useMemo(() => formatShortDate(updatedAt, lang), [updatedAt, lang]);

  return (
    <div
      className={`group relative w-full max-w-[296px] mx-auto select-none ${
        isGenerating ? "cursor-default" : "cursor-pointer"
      }`}
      style={{
        perspective: "1200px",
        zIndex: isActive ? 40 : 1,
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => !isMenuOpen && setIsHovered(false)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("[data-menu]")) return;
        if (isGenerating) return;
        onClick?.();
      }}
    >
      <div className="relative w-full" style={{ perspective: "1200px" }}>
        {/* Back panel — exact rotateX: 15deg spring from Folders UI */}
        <motion.div
          className="relative z-0 rounded-2xl overflow-visible"
          animate={{
            rotateX: isActive ? 15 : 0,
            backgroundColor: isGenerating ? "#111111" : "#1e1e1e",
          }}
          transition={{
            rotateX: { type: "spring", stiffness: 200, damping: 25, mass: 0.8 },
            backgroundColor: { duration: 0.3, ease: EASE_OUT_EXPO },
          }}
          style={{
            height: "220px",
            border: "1px solid rgba(255, 255, 255, 0.07)",
            transformStyle: "preserve-3d",
            transformOrigin: "center bottom",
          }}
        >
          {(isGenerating || (isActive && !hasUserImages)) && (
            <Sparkles count={isGenerating ? 16 : 8} variant={isGenerating ? "generating" : "live"} />
          )}

          {/* Subtle ambient tint glow when hovered */}
          <div
            className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-500 group-hover:opacity-100"
            style={{
              background: `radial-gradient(circle at 50% 25%, ${color}22, transparent 70%)`,
            }}
          />

          <motion.div
            className="absolute inset-0"
            animate={{ rotateX: isActive ? -15 : 0 }}
            transition={{ type: "spring", stiffness: 200, damping: 25, mass: 0.8 }}
            style={{ transformStyle: "flat", transformOrigin: "center bottom" }}
          >
            {[0, 1, 2, 3, 4].map((imgIndex) => {
              const pos = imagePositions[imgIndex];
              const centerIndex = 2;
              const distanceFromCenter = Math.abs(imgIndex - centerIndex);
              const zIndex = 10 - distanceFromCenter;

              const brightness = distanceFromCenter === 0 ? 1 : distanceFromCenter === 1 ? 0.58 : 0.32;
              const blurAmount = distanceFromCenter === 0 ? 0 : distanceFromCenter === 1 ? 0.5 : 1.4;
              const yOffset = -16 * (1 - distanceFromCenter / centerIndex) || 0;
              const scale = distanceFromCenter === 0 ? 1.05 : distanceFromCenter === 1 ? 0.95 : 0.88;

              const xPos = isActive ? pos.x * 1.32 : pos.x;
              const yPos = isActive ? -10 + yOffset : 10 + yOffset;
              const rotation = isActive ? pos.rotate * 1.28 : pos.rotate;
              const finalScale = isActive ? scale * 1.02 : scale;
              const staggerDelay = distanceFromCenter * 0.06;

              const userImage = hasUserImages ? images[imgIndex % images.length] : null;

              return (
                <motion.div
                  key={imgIndex}
                  className="absolute left-1/2 top-0"
                  initial={false}
                  animate={{
                    x: `calc(-50% + ${xPos}px)`,
                    y: yPos,
                    rotate: rotation,
                    scale: isGenerating ? 0.8 : finalScale,
                    opacity: isGenerating ? 0 : hasUserImages ? 1 : distanceFromCenter === 0 ? 0.92 : distanceFromCenter === 1 ? 0.55 : 0.28,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 120,
                    damping: 16,
                    mass: 0.9,
                    delay: staggerDelay,
                  }}
                  style={{ zIndex }}
                >
                  <div className="h-[150px] w-[94px] overflow-hidden rounded-lg border border-white/10 shadow-xl">
                    {userImage ? (
                      <motion.img
                        src={userImage}
                        alt={`${title} ${imgIndex + 1}`}
                        className="h-full w-full object-cover"
                        animate={{
                          filter: `brightness(${isActive ? Math.min(1, brightness + 0.22) : brightness}) contrast(1.06) saturate(${1 - distanceFromCenter * 0.15}) blur(${isActive ? 0 : blurAmount}px)`,
                        }}
                        transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
                      />
                    ) : (
                      <div
                        className="flex h-full w-full flex-col items-center justify-center gap-2 p-2"
                        style={{
                          background:
                            distanceFromCenter === 0
                              ? `linear-gradient(155deg, ${color}26 0%, rgba(30,30,34,0.95) 65%, rgba(18,18,20,0.98) 100%)`
                              : "linear-gradient(155deg, rgba(255,255,255,0.06) 0%, rgba(22,22,25,0.94) 100%)",
                        }}
                      >
                        {distanceFromCenter === 0 && (
                          <>
                            <FallbackCardIcon hint={categoryHint} />
                            <div className="h-1 w-8 rounded-full bg-white/15" />
                            <div className="h-1 w-5 rounded-full bg-white/10" />
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </motion.div>

        {/* Front panel — exact rotateX: -25deg glass flap from Folders UI */}
        <motion.div
          className="absolute bottom-0 left-0 right-0 z-10 rounded-2xl overflow-hidden"
          animate={{
            rotateX: isActive ? -25 : 0,
            backgroundColor: isGenerating ? "rgba(20, 20, 20, 0.88)" : "rgba(26, 26, 26, 0.84)",
          }}
          transition={{
            rotateX: { type: "spring", stiffness: 180, damping: 22, mass: 0.8 },
            backgroundColor: { duration: 0.3, ease: EASE_OUT_EXPO },
          }}
          style={{
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            transformStyle: "preserve-3d",
            transformOrigin: "center bottom",
          }}
        >
          <div className="relative flex items-start justify-between gap-2 px-4 py-3.5">
            <h3 className="font-semibold text-white/85 group-hover:text-white transition-colors text-[15px] leading-snug line-clamp-2 min-h-[2.5rem] min-w-0 flex-1">
              {title}
            </h3>
            {badge && (
              <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-white/70">
                {badge}
              </span>
            )}
          </div>

          <div className="relative h-[46px]">
            <div className="absolute inset-x-0 top-0 h-[1px] bg-white/[0.06]" />
            {isGenerating && (
              <motion.div
                className="absolute top-0 left-0 h-[1.5px] bg-sky-400/70"
                initial={{ width: "0%" }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.2 }}
              />
            )}

            <div className="relative flex h-full items-center justify-between px-3.5">
              {isGenerating ? (
                <span className="text-[13px] text-transparent bg-clip-text bg-gradient-to-r from-white/50 via-white/90 to-white/50 bg-[length:200%_100%] animate-shimmer">
                  {lang === "ar" ? "جارٍ الفحص..." : "Scanning..."}
                </span>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <SlotNumber value={count} isSpinning={false} />
                    <span className="text-[12.5px] text-white/60 truncate">{countLabel}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] text-white/45 hidden sm:inline">{formattedDate}</span>
                    {(onRename || onDelete || onImport) && (
                      <DropdownMenu.Root onOpenChange={setIsMenuOpen}>
                        <DropdownMenu.Trigger asChild>
                          <button
                            data-menu
                            type="button"
                            aria-label="Folder options"
                            className="p-1.5 rounded-md hover:bg-white/[0.08] transition-colors focus:outline-none"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreVertical className="w-4 h-4 text-white/50" />
                          </button>
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.Content
                            data-menu
                            align="end"
                            side="top"
                            sideOffset={6}
                            onClick={(e) => e.stopPropagation()}
                            className="z-[90] w-44 rounded-xl border border-white/10 bg-[#1a1a1a]/95 p-1 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.6)]"
                          >
                            {onImport && (
                              <DropdownMenu.Item
                                onSelect={onImport}
                                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-white/80 outline-none hover:bg-white/10 hover:text-white"
                              >
                                <Upload className="h-3.5 w-3.5" />
                                {lang === "ar" ? "استيراد ملفات هنا" : "Import files here"}
                              </DropdownMenu.Item>
                            )}
                            {onRename && (
                              <DropdownMenu.Item
                                onSelect={onRename}
                                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-white/80 outline-none hover:bg-white/10 hover:text-white"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                {lang === "ar" ? "إعادة تسمية" : "Rename"}
                              </DropdownMenu.Item>
                            )}
                            {onDelete && !isSystem && (
                              <DropdownMenu.Item
                                onSelect={onDelete}
                                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-red-400 outline-none hover:bg-red-500/15"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {lang === "ar" ? "حذف" : "Delete"}
                              </DropdownMenu.Item>
                            )}
                          </DropdownMenu.Content>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Root>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
