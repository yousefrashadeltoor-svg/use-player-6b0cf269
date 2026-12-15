"use client";

import React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Download,
  FileText,
  Film,
  FolderInput,
  Headphones,
  Image as ImageIcon,
  ListPlus,
  MoreHorizontal,
  Music2,
  Pencil,
  Play,
  Star,
  Trash2,
} from "lucide-react";
import type { MediaFileItem } from "@/lib/types";
import { useMediaStore } from "@/store/use-media-store";
import { formatBytes, formatDuration } from "@/lib/utils";

export function CategoryIcon({ category, className = "h-4 w-4" }: { category: string; className?: string }) {
  switch (category) {
    case "audio":
      return <Music2 className={`${className} text-sky-400`} />;
    case "video":
      return <Film className={`${className} text-purple-400`} />;
    case "image":
      return <ImageIcon className={`${className} text-emerald-400`} />;
    default:
      return <FileText className={`${className} text-amber-400`} />;
  }
}

export function MediaItemRow({
  item,
  index,
  onPlayOverride,
}: {
  item: MediaFileItem;
  index?: number;
  onPlayOverride?: () => void;
}) {
  const {
    playback,
    folders,
    playlists,
    openMedia,
    playAudio,
    toggleFavorite,
    setEditingMedia,
    updateMedia,
    addToPlaylist,
    deleteMedia,
  } = useMediaStore();

  const isAr = playback.language === "ar";
  const isCurrent = playback.activeMediaId === item.id || playback.activeVideoId === item.id;
  const customPlaylists = playlists.filter((p) => !p.isSmart);

  const storageBadge =
    item.storageMode === "opfs"
      ? "OPFS"
      : item.storageMode === "local-handle"
        ? isAr ? "مباشر" : "Local"
        : item.storageMode === "stream"
          ? "HLS"
          : null;

  return (
    <div
      onClick={() => (onPlayOverride ? onPlayOverride() : void openMedia(item))}
      className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all cursor-pointer border ${
        isCurrent
          ? "border-sky-400/30 bg-sky-500/10"
          : "border-transparent hover:border-white/8 hover:bg-white/[0.045]"
      }`}
    >
      {index !== undefined && (
        <span className="hidden sm:inline-block w-6 text-center text-[11px] font-mono text-white/35 tabular-nums shrink-0">
          {index + 1}
        </span>
      )}

      <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#222]">
        {item.coverUrl ? (
          <img src={item.coverUrl} alt={item.title} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <CategoryIcon category={item.category} />
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity">
          <Play className="h-4 w-4 text-white fill-white" />
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-white truncate">{item.title}</p>
          {storageBadge && (
            <span className="shrink-0 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-1.5 py-0.2 text-[9.5px] font-mono text-emerald-300">
              {storageBadge}
            </span>
          )}
        </div>
        <p className="text-xs text-white/50 truncate">
          {item.artist
            ? `${item.artist}${item.album ? ` · ${item.album}` : ""}`
            : `${item.extension.toUpperCase() || item.category} · ${formatBytes(item.sizeBytes)}`}
        </p>
      </div>

      <span className="hidden md:inline-block text-[11px] font-mono uppercase text-white/40 shrink-0">
        {item.extension}
      </span>

      <span className="text-xs font-mono text-white/55 tabular-nums shrink-0">
        {item.durationSec > 0 ? formatDuration(item.durationSec) : formatBytes(item.sizeBytes)}
      </span>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void toggleFavorite(item);
        }}
        className="p-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0"
        aria-label="Favorite"
      >
        <Star className={`h-4 w-4 ${item.isFavorite ? "fill-amber-400 text-amber-400" : "text-white/35 group-hover:text-white/70"}`} />
      </button>

      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            className="p-1.5 rounded-lg text-white/45 hover:bg-white/10 hover:text-white shrink-0"
            aria-label="More options"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={5}
            onClick={(e) => e.stopPropagation()}
            className="z-[110] w-52 rounded-xl border border-white/12 bg-[#1a1a1a]/95 p-1 backdrop-blur-xl shadow-2xl text-xs"
          >
            <DropdownMenu.Item
              onSelect={() => setEditingMedia(item)}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-white/85 outline-none hover:bg-white/10"
            >
              <Pencil className="h-3.5 w-3.5 text-sky-400" />
              {isAr ? "تعديل الاسم / الغلاف / البيانات" : "Edit name, cover & tags"}
            </DropdownMenu.Item>

            {item.category === "video" && (
              <DropdownMenu.Item
                onSelect={() => void playAudio(item, undefined, true)}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-white/85 outline-none hover:bg-white/10"
              >
                <Headphones className="h-3.5 w-3.5 text-purple-400" />
                {isAr ? "تشغيل كصوت في الخلفية" : "Play as background audio"}
              </DropdownMenu.Item>
            )}

            {customPlaylists.length > 0 && (
              <DropdownMenu.Sub>
                <DropdownMenu.SubTrigger className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-white/85 outline-none hover:bg-white/10">
                  <ListPlus className="h-3.5 w-3.5 text-emerald-400" />
                  {isAr ? "إضافة لقائمة تشغيل" : "Add to playlist"}
                </DropdownMenu.SubTrigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.SubContent className="z-[120] w-44 rounded-xl border border-white/12 bg-[#1a1a1a] p-1 shadow-xl">
                    {customPlaylists.map((pl) => (
                      <DropdownMenu.Item
                        key={pl.id}
                        onSelect={() => void addToPlaylist(pl.id, item.id)}
                        className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs text-white/80 outline-none hover:bg-white/10 truncate"
                      >
                        {pl.name}
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.SubContent>
                </DropdownMenu.Portal>
              </DropdownMenu.Sub>
            )}

            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-white/85 outline-none hover:bg-white/10">
                <FolderInput className="h-3.5 w-3.5 text-amber-400" />
                {isAr ? "نقل إلى مجلد" : "Move to folder"}
              </DropdownMenu.SubTrigger>
              <DropdownMenu.Portal>
                <DropdownMenu.SubContent className="z-[120] max-h-60 overflow-y-auto w-44 rounded-xl border border-white/12 bg-[#1a1a1a] p-1 shadow-xl">
                  {folders.map((f) => (
                    <DropdownMenu.Item
                      key={f.id}
                      onSelect={() => void updateMedia(item.id, { folderId: f.id })}
                      className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs text-white/80 outline-none hover:bg-white/10 truncate"
                    >
                      {f.name}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.SubContent>
              </DropdownMenu.Portal>
            </DropdownMenu.Sub>

            {item.storageMode === "vault" && (
              <DropdownMenu.Item asChild>
                <a
                  href={`/api/media/${encodeURIComponent(item.id)}/stream?download=1`}
                  download={item.originalName}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-white/85 outline-none hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isAr ? "تنزيل الملف" : "Download"}
                </a>
              </DropdownMenu.Item>
            )}

            <DropdownMenu.Separator className="my-1 h-px bg-white/10" />
            <DropdownMenu.Item
              onSelect={() => void deleteMedia(item.id, false)}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-red-400 outline-none hover:bg-red-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isAr ? "نقل لسلة المحذوفات" : "Move to Trash"}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
