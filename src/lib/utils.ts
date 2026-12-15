import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { MediaCategory } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, i);
  return `${val >= 100 || i === 0 ? Math.round(val) : val.toFixed(1)} ${units[i]}`;
}

export function formatShortDate(iso: string | Date, lang: "ar" | "en" = "ar"): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

const AUDIO_EXTS = new Set([
  "mp3", "wav", "flac", "aac", "m4a", "ogg", "opus", "wma", "aiff", "alac", "mid", "midi", "amr", "ac3", "weba",
]);
const VIDEO_EXTS = new Set([
  "mp4", "webm", "mov", "mkv", "avi", "m4v", "ogv", "3gp", "flv", "ts", "m3u8", "wmv", "mpg", "mpeg",
]);
const IMAGE_EXTS = new Set([
  "jpg", "jpeg", "png", "webp", "gif", "svg", "avif", "bmp", "ico", "tiff", "tif", "heic",
]);
const DOC_EXTS = new Set([
  "pdf", "doc", "docx", "xls", "xlsx", "csv", "tsv", "ppt", "pptx", "txt", "md", "markdown",
  "json", "xml", "yaml", "yml", "html", "htm", "css", "js", "jsx", "ts", "tsx", "py", "java",
  "c", "cpp", "rs", "go", "sql", "sh", "log", "rtf", "ini", "toml", "lrc", "srt", "vtt",
]);

export function getExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  if (idx <= 0 || idx === filename.length - 1) return "";
  return filename.slice(idx + 1).toLowerCase().trim();
}

export function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  if (idx <= 0) return filename;
  return filename.slice(0, idx);
}

export function detectCategory(filename: string, mimeType = ""): MediaCategory {
  const ext = getExtension(filename);
  const mime = mimeType.toLowerCase();
  if (AUDIO_EXTS.has(ext) || mime.startsWith("audio/")) return "audio";
  if (VIDEO_EXTS.has(ext) || mime.startsWith("video/") || mime.includes("mpegurl")) return "video";
  if (IMAGE_EXTS.has(ext) || mime.startsWith("image/")) return "image";
  if (
    DOC_EXTS.has(ext) ||
    mime.startsWith("text/") ||
    mime === "application/pdf" ||
    mime.includes("word") ||
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    mime.includes("json") ||
    mime.includes("xml")
  ) {
    return "document";
  }
  return "other";
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").replace(/\s+/g, " ").trim().slice(0, 200) || "file";
}

export interface LrcLine {
  timeSec: number;
  text: string;
}

export function parseLrcLyrics(raw: string): { synced: boolean; lines: LrcLine[] } {
  if (!raw || !raw.trim()) return { synced: false, lines: [] };
  const rows = raw.split(/\r?\n/);
  const syncedLines: LrcLine[] = [];
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const row of rows) {
    const matches = [...row.matchAll(timeRegex)];
    if (matches.length > 0) {
      const text = row.replace(timeRegex, "").trim();
      for (const m of matches) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const msStr = (m[3] || "0").padEnd(3, "0").slice(0, 3);
        const ms = parseInt(msStr, 10);
        syncedLines.push({ timeSec: min * 60 + sec + ms / 1000, text });
      }
    }
  }

  if (syncedLines.length > 0) {
    syncedLines.sort((a, b) => a.timeSec - b.timeSec);
    return { synced: true, lines: syncedLines };
  }

  return {
    synced: false,
    lines: rows.map((text, idx) => ({ timeSec: idx, text: text.trim() })).filter((l) => l.text.length > 0),
  };
}

export function srtToVtt(content: string): string {
  const trimmed = content.trim();
  if (trimmed.startsWith("WEBVTT")) return trimmed;
  const converted = trimmed
    .replace(/\r\n/g, "\n")
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  return `WEBVTT\n\n${converted}\n`;
}

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const EQ_LABELS = ["32", "64", "125", "250", "500", "1K", "2K", "4K", "8K", "16K"] as const;

export const EQ_PRESETS: Record<string, { labelAr: string; labelEn: string; bands: number[] }> = {
  normal: { labelAr: "عادي", labelEn: "Normal", bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  flat: { labelAr: "مسطح", labelEn: "Flat", bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  pop: { labelAr: "بوب", labelEn: "Pop", bands: [-1, 1, 3, 4, 3, 0, -1, 1, 2, 3] },
  rock: { labelAr: "روك", labelEn: "Rock", bands: [5, 4, 2, -1, -2, 1, 3, 4, 5, 5] },
  jazz: { labelAr: "جاز", labelEn: "Jazz", bands: [3, 2, 1, 2, -1, -1, 0, 2, 3, 4] },
  classical: { labelAr: "كلاسيك", labelEn: "Classical", bands: [4, 3, 2, 1, -1, -1, 0, 2, 4, 5] },
  dance: { labelAr: "دانس", labelEn: "Dance", bands: [6, 5, 3, 0, -1, 0, 2, 4, 5, 3] },
  hiphop: { labelAr: "هيب هوب", labelEn: "Hip-Hop", bands: [7, 6, 4, 1, -1, -1, 1, 2, 3, 2] },
  metal: { labelAr: "ميتال", labelEn: "Heavy Metal", bands: [5, 3, 1, -2, -3, 1, 4, 6, 6, 4] },
  folk: { labelAr: "فولك", labelEn: "Folk", bands: [2, 1, 0, 2, 3, 2, 1, 0, 1, 2] },
  vocal: { labelAr: "صوتي / بودكاست", labelEn: "Vocal", bands: [-3, -2, 0, 3, 5, 5, 3, 1, 0, -2] },
  deep_bass: { labelAr: "بيس عميق", labelEn: "Deep Bass", bands: [9, 7, 5, 2, 0, 0, 0, 1, 2, 2] },
};

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getMediaStreamUrl(id: string): string {
  return `/api/media/${encodeURIComponent(id)}/stream`;
}
