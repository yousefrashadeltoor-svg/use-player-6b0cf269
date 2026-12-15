"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FlipHorizontal,
  Image as ImageIcon,
  Info,
  Pause,
  Play,
  RotateCw,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { useMediaStore } from "@/store/use-media-store";
import { formatBytes } from "@/lib/utils";

export function ImageLightbox() {
  const {
    media,
    lightboxMediaId,
    setLightboxMediaId,
    resolveMediaUrl,
    toggleFavorite,
    updatePlayback,
    playback,
  } = useMediaStore();

  const isAr = playback.language === "ar";
  const images = useMemo(() => media.filter((m) => !m.isTrashed && m.category === "image"), [media]);
  const currentIdx = images.findIndex((m) => m.id === lightboxMediaId);
  const item = currentIdx >= 0 ? images[currentIdx] : null;

  const [src, setSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flip, setFlip] = useState(false);
  const [filterMode, setFilterMode] = useState<"none" | "grayscale" | "sepia" | "vivid">("none");
  const [slideshow, setSlideshow] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [exifData, setExifData] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!item) {
      setSrc(null);
      return;
    }
    setZoom(1);
    setRotation(0);
    setFlip(false);
    setExifData({});
    let cancelled = false;

    void resolveMediaUrl(item).then(async (url) => {
      if (cancelled || !url) return;
      setSrc(url);
      try {
        const exifr = await import("exifr");
        const parsed = await exifr.parse(url);
        if (!cancelled && parsed && typeof parsed === "object") {
          const clean: Record<string, string> = {};
          for (const key of ["Make", "Model", "LensModel", "FNumber", "ISO", "ExposureTime", "FocalLength", "DateTimeOriginal"]) {
            if (parsed[key] !== undefined) clean[key] = String(parsed[key]);
          }
          setExifData(clean);
        }
      } catch {
        // Not all images contain EXIF
      }
    });

    return () => {
      cancelled = true;
    };
  }, [item, resolveMediaUrl]);

  useEffect(() => {
    if (!slideshow || images.length <= 1 || currentIdx < 0) return;
    const t = setInterval(() => {
      const next = images[(currentIdx + 1) % images.length];
      setLightboxMediaId(next.id);
    }, 3200);
    return () => clearInterval(t);
  }, [slideshow, images, currentIdx, setLightboxMediaId]);

  if (!item) return null;

  const goPrev = () => {
    if (images.length <= 1) return;
    setLightboxMediaId(images[(currentIdx - 1 + images.length) % images.length].id);
  };
  const goNext = () => {
    if (images.length <= 1) return;
    setLightboxMediaId(images[(currentIdx + 1) % images.length].id);
  };

  const cssFilter =
    filterMode === "grayscale"
      ? "grayscale(100%)"
      : filterMode === "sepia"
        ? "sepia(80%)"
        : filterMode === "vivid"
          ? "saturate(150%) contrast(112%)"
          : "none";

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[130] flex flex-col bg-black/92 backdrop-blur-xl"
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{item.title}</h3>
            <p className="text-[11px] text-white/55">
              {currentIdx + 1} / {images.length} · {formatBytes(item.sizeBytes)}
              {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void toggleFavorite(item)}
              className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <Star className={`h-4 w-4 ${item.isFavorite ? "fill-amber-400 text-amber-400" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setSlideshow((v) => !v)}
              title={isAr ? "عرض شرائح تلقائي" : "Slideshow"}
              className={`rounded-lg p-2 ${slideshow ? "bg-sky-500 text-white" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              {slideshow ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
              className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
              className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setFlip((f) => !f)}
              className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <FlipHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const modes: Array<"none" | "grayscale" | "sepia" | "vivid"> = ["none", "vivid", "grayscale", "sepia"];
                setFilterMode(modes[(modes.indexOf(filterMode) + 1) % modes.length]);
              }}
              className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20"
            >
              {filterMode}
            </button>
            {item.coverUrl && (
              <button
                type="button"
                onClick={() => {
                  updatePlayback({ polarBgUrl: item.coverUrl!, playerBgUrl: item.coverUrl! }, true);
                  toast.success(isAr ? "تم تعيين الصورة كخلفية للمشغل و Polar.ai!" : "Set as Player & Polar.ai wallpaper!");
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isAr ? "خلفية" : "Wallpaper"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowInfo((v) => !v)}
              className={`rounded-lg p-2 ${showInfo ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              <Info className="h-4 w-4" />
            </button>
            {src && (
              <a
                href={item.storageMode === "vault" ? `${src}?download=1` : src}
                download={item.originalName}
                className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
              >
                <Download className="h-4 w-4" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setLightboxMediaId(null)}
              className="rounded-lg bg-red-500/20 p-2 text-red-300 hover:bg-red-500/35"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Center canvas */}
        <div
          className="relative flex-1 flex items-center justify-center overflow-hidden p-4"
          onWheel={(e) => {
            setZoom((z) => Math.max(0.5, Math.min(4, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2)))));
          }}
        >
          {images.length > 1 && (
            <button
              type="button"
              onClick={goPrev}
              className="absolute left-4 z-10 rounded-full bg-black/60 p-3 text-white hover:bg-black/85"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          {src && (
            <motion.img
              key={item.id}
              src={src}
              alt={item.title}
              drag={zoom > 1}
              dragConstraints={{ left: -400, right: 400, top: -300, bottom: 300 }}
              className="max-h-full max-w-full object-contain rounded-lg shadow-2xl select-none transition-transform duration-200"
              style={{
                transform: `scale(${zoom * (flip ? -1 : 1)}, ${zoom}) rotate(${rotation}deg)`,
                filter: cssFilter,
              }}
              draggable={false}
            />
          )}

          {images.length > 1 && (
            <button
              type="button"
              onClick={goNext}
              className="absolute right-4 z-10 rounded-full bg-black/60 p-3 text-white hover:bg-black/85"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}

          {showInfo && (
            <div className="absolute bottom-4 end-4 z-20 w-72 rounded-2xl border border-white/15 bg-black/80 p-4 backdrop-blur-xl text-xs space-y-1.5">
              <p className="font-semibold text-white mb-2">{isAr ? "بيانات الصورة (EXIF)" : "Image Metadata (EXIF)"}</p>
              <div className="flex justify-between text-white/75">
                <span>{isAr ? "الاسم:" : "File:"}</span>
                <span className="truncate max-w-[160px]">{item.originalName}</span>
              </div>
              <div className="flex justify-between text-white/75">
                <span>{isAr ? "التخزين:" : "Storage:"}</span>
                <span className="font-mono uppercase">{item.storageMode}</span>
              </div>
              {Object.entries(exifData).map(([k, v]) => (
                <div key={k} className="flex justify-between text-white/70">
                  <span>{k}:</span>
                  <span className="truncate max-w-[150px] font-mono">{v}</span>
                </div>
              ))}
              {Object.keys(exifData).length === 0 && (
                <p className="text-white/45 pt-1">{isAr ? "لا توجد بيانات كاميرا EXIF إضافية." : "No embedded camera EXIF tags."}</p>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
