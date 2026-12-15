"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Database, FileText, FolderOpen, HardDrive, Link2, Loader2, Pause, Play, RotateCcw, Upload, X, XCircle } from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { usePrefs } from "@/lib/prefs";
import { isOpfsSupported } from "@/lib/opfs-storage";
import { isFilePickerSupported, isFileSystemAccessSupported } from "@/lib/local-fs";
import { cancelImport, dismissImportWindow, pauseImport, resumeImport, retryFailedImports, useImportJob } from "@/lib/importer";
import { formatBytes, formatDuration } from "@/lib/utils";

type Dest = "idb" | "opfs" | "link-files" | "link-folder" | "url";

export function ImportCenter() {
  const { importModalOpen, setImportModalOpen, importFiles, linkDeviceFolder, linkDeviceFiles, addStreamUrl, folders, selectedFolderId, playback } = useMediaStore();
  const prefs = usePrefs();
  const isAr = playback.language === "ar";
  const [dest, setDest] = useState<Dest>(prefs.importDest === "opfs" ? "opfs" : prefs.importDest === "link" ? "link-folder" : "idb");
  const [folderId, setFolderId] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [streamTitle, setStreamTitle] = useState("");
  const [streamCat, setStreamCat] = useState<"video" | "audio">("video");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);
  const active = useImportJob((j) => j.active);

  useEffect(() => setFolderId(selectedFolderId || ""), [selectedFolderId, importModalOpen]);
  if (!importModalOpen) return null;

  const opfs = isOpfsSupported();
  const fsa = isFileSystemAccessSupported();
  const picker = isFilePickerSupported();

  const options: Array<{ id: Dest; icon: React.ReactNode; title: string; desc: string; ok: boolean; note?: string }> = [
    { id: "idb", icon: <Database className="h-5 w-5 text-sky-400" />, title: "IndexedDB", desc: isAr ? "نسخة داخل التطبيق على أجزاء 8MB — تعمل في كل المتصفحات" : "Copy into the app in 8MB chunks — works everywhere", ok: true },
    { id: "opfs", icon: <HardDrive className="h-5 w-5 text-emerald-400" />, title: "OPFS", desc: isAr ? "نسخة داخل نظام ملفات المتصفح الخاص — كتابة متدفقة أسرع" : "Copy into the browser's private file system — fastest streaming", ok: opfs, note: opfs ? undefined : isAr ? "غير مدعوم هنا" : "Unsupported here" },
    { id: "link-files", icon: <FileText className="h-5 w-5 text-amber-400" />, title: isAr ? "فتح مباشر" : "Open directly", desc: isAr ? "بدون نسخ: ملفات من جهازك تُحفظ صلاحيتها في IndexedDB" : "No copy: device files, permission saved in IndexedDB", ok: picker, note: picker ? undefined : isAr ? "يحتاج Chrome/Edge" : "Needs Chrome/Edge" },
    { id: "link-folder", icon: <FolderOpen className="h-5 w-5 text-fuchsia-400" />, title: isAr ? "ربط مجلد" : "Link folder", desc: isAr ? "مجلد كامل في مكانه بدون نسخ، يختفي منه ما تُسحب صلاحيته" : "A whole folder in place; hides if permission is revoked", ok: fsa, note: fsa ? undefined : isAr ? "يحتاج Chrome/Edge" : "Needs Chrome/Edge" },
    { id: "url", icon: <Link2 className="h-5 w-5 text-rose-400" />, title: isAr ? "رابط" : "URL", desc: isAr ? "رابط مباشر أو HLS (.m3u8) — يتطلب اتصالاً عند التشغيل" : "Direct or HLS link — needs a connection to play", ok: true },
  ];

  const startCopy = async (list: FileList | File[] | null) => {
    if (!list || list.length === 0) return;
    prefs.set({ importDest: dest === "opfs" ? "opfs" : "idb" });
    setImportModalOpen(false);
    await importFiles(Array.from(list), dest === "opfs" ? "opfs" : "vault", folderId || null);
  };

  const go = async () => {
    if (dest === "idb" || dest === "opfs") fileRef.current?.click();
    else if (dest === "link-files") {
      prefs.set({ importDest: "link" });
      setImportModalOpen(false);
      await linkDeviceFiles();
    } else if (dest === "link-folder") {
      prefs.set({ importDest: "link" });
      setImportModalOpen(false);
      await linkDeviceFolder();
    } else if (dest === "url" && streamUrl.trim()) {
      await addStreamUrl(streamTitle, streamUrl, streamCat);
      setStreamUrl("");
      setStreamTitle("");
      setImportModalOpen(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm" onClick={() => setImportModalOpen(false)}>
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 14 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setDrag(false); void startCopy(e.dataTransfer.files); }}
          className={`max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-3xl border bg-[#191919] p-4 shadow-2xl sm:p-6 ${drag ? "border-sky-400" : "border-white/15"}`}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">{isAr ? "استيراد الملفات" : "Import files"}</h2>
              <p className="text-xs text-white/55">{isAr ? "اختر أين تُحفظ الملفات فعلياً — الخيار حقيقي وليس شكلياً." : "Choose where files really live — each option is real."}</p>
            </div>
            <button type="button" onClick={() => setImportModalOpen(false)} className="rounded-full p-1.5 text-white/60 hover:bg-white/10"><X className="h-4 w-4" /></button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {options.map((o) => (
              <button key={o.id} type="button" disabled={!o.ok} onClick={() => setDest(o.id)}
                className={`flex items-start gap-3 rounded-2xl border p-3 text-start transition-all ${dest === o.id ? "border-sky-400/60 bg-sky-500/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"} ${!o.ok ? "opacity-40" : ""}`}>
                {o.icon}
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-white">{o.title}</span>
                  <span className="block text-[10.5px] leading-snug text-white/55">{o.desc}</span>
                  {o.note && <span className="mt-1 block text-[10px] text-amber-300">{o.note}</span>}
                </span>
              </button>
            ))}
          </div>

          {dest === "url" && (
            <div className="mt-3 space-y-2">
              <input value={streamTitle} onChange={(e) => setStreamTitle(e.target.value)} placeholder={isAr ? "الاسم (اختياري)" : "Title (optional)"} className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-sky-400" />
              <input value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)} placeholder="https://…/video.mp4 | .m3u8 | .mp3" dir="ltr" className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-sky-400" />
              <div className="flex gap-2">
                {(["video", "audio"] as const).map((c) => (
                  <button key={c} type="button" onClick={() => setStreamCat(c)} className={`rounded-full px-3 py-1 text-[11px] ${streamCat === c ? "bg-white text-black" : "bg-white/10 text-white/70"}`}>{c === "video" ? (isAr ? "فيديو" : "Video") : (isAr ? "صوت" : "Audio")}</button>
                ))}
              </div>
            </div>
          )}

          {dest !== "url" && dest !== "link-files" && dest !== "link-folder" && (
            <p className="mt-3 text-[11px] text-white/45">{isAr ? "يمكنك أيضاً سحب الملفات وإفلاتها هنا مباشرة." : "You can also drag & drop files right here."}</p>
          )}

          <div className="mt-3 flex items-center gap-2">
            <label className="text-[11px] text-white/55">{isAr ? "المجلد الهدف" : "Target folder"}</label>
            <select value={folderId} onChange={(e) => setFolderId(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white">
              <option value="">{isAr ? "تلقائي حسب النوع" : "Auto by type"}</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={active || (dest === "url" && !streamUrl.trim())} onClick={() => void go()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-black disabled:opacity-40">
              <Upload className="h-4 w-4" />
              {dest === "idb" || dest === "opfs" ? (isAr ? "اختيار ملفات…" : "Choose files…") : dest === "link-files" ? (isAr ? "فتح ملفات من الجهاز…" : "Open device files…") : dest === "link-folder" ? (isAr ? "اختيار مجلد…" : "Choose folder…") : isAr ? "إضافة الرابط" : "Add link"}
            </button>
            {(dest === "idb" || dest === "opfs") && (
              <button type="button" onClick={() => dirRef.current?.click()} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-xs text-white/85 hover:bg-white/10">
                <FolderOpen className="h-4 w-4" />{isAr ? "نسخ مجلد" : "Copy a folder"}
              </button>
            )}
          </div>

          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { void startCopy(e.target.files); e.target.value = ""; }} />
          <input ref={dirRef} type="file" multiple className="hidden" {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} onChange={(e) => { void startCopy(e.target.files); e.target.value = ""; }} />
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export function ImportProgressWindow() {
  const j = useImportJob();
  const lang = useMediaStore((s) => s.playback.language);
  const isAr = lang === "ar";
  if (!j.open) return null;
  const pct = j.totalBytes > 0 ? Math.min(100, (j.doneBytes / j.totalBytes) * 100) : j.totalFiles > 0 ? (j.doneFiles / j.totalFiles) * 100 : 0;
  const finished = !j.active && (j.status === "done" || j.status === "canceled" || j.status === "error");
  const remaining = Math.max(0, j.totalFiles - j.doneFiles - j.failedFiles);
  const catAr: Record<string, string> = { audio: "صوتي", video: "فيديو", image: "صور", document: "مستندات", other: "أخرى" };
  const destLabel = j.dest === "idb" ? "IndexedDB" : j.dest === "opfs" ? "OPFS" : j.dest === "link-files" ? (isAr ? "فتح مباشر" : "Direct") : isAr ? "ربط مجلد" : "Linked folder";

  return (
    <div className="fixed inset-0 z-[140] flex items-end justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:items-center" role="dialog" aria-label="Import progress">
      <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-full max-w-lg rounded-3xl border border-white/15 bg-[#17171a] p-4 shadow-2xl sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {j.active ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" /> : j.status === "done" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">{j.phase || (isAr ? "الاستيراد" : "Import")}</p>
              <p className="truncate text-[11px] text-white/50">{destLabel} · {j.status === "paused" ? (isAr ? "متوقف مؤقتاً" : "paused") : j.status === "scanning" ? (isAr ? "جارٍ الفحص" : "scanning") : ""}</p>
            </div>
          </div>
          {finished && <button type="button" onClick={dismissImportWindow} className="rounded-full p-1.5 text-white/60 hover:bg-white/10"><X className="h-4 w-4" /></button>}
        </div>

        <div className="mt-3">
          <div className="mb-1 flex items-end justify-between text-xs">
            <span className="text-2xl font-black tabular-nums text-white">{pct.toFixed(pct < 10 ? 1 : 0)}%</span>
            <span className="tabular-nums text-white/60">{formatBytes(j.doneBytes)} / {formatBytes(j.totalBytes)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/10" dir="ltr">
            <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-[width] duration-200" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
          {[
            [isAr ? "الملفات" : "Files", `${j.doneFiles}/${j.totalFiles}`],
            [isAr ? "المتبقي" : "Left", String(remaining)],
            [isAr ? "السرعة" : "Speed", j.speedBps > 0 ? `${formatBytes(j.speedBps)}/s` : "—"],
            [isAr ? "الوقت المتبقي" : "ETA", j.etaSec && j.etaSec > 0 ? formatDuration(Math.round(j.etaSec)) : "—"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white/[0.05] px-2.5 py-2"><p className="text-white/45">{k}</p><p className="font-bold tabular-nums text-white">{v}</p></div>
          ))}
        </div>

        {j.active && j.currentName && <p className="mt-2 truncate text-[11px] text-white/60" dir="auto">{isAr ? "الحالي: " : "Now: "}{j.currentName}</p>}

        <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto pe-1 text-[11px]">
          {j.items.slice(0, 400).map((it, i) => (
            <li key={i} className="flex items-center gap-2 rounded-lg bg-white/[0.03] px-2 py-1">
              {it.status === "done" ? <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" /> : it.status === "failed" ? <XCircle className="h-3 w-3 shrink-0 text-red-400" /> : it.status === "active" ? <Loader2 className="h-3 w-3 shrink-0 animate-spin text-sky-400" /> : <span className="h-3 w-3 shrink-0 rounded-full border border-white/20" />}
              <span className="min-w-0 flex-1 truncate text-white/80" dir="auto">{it.name}</span>
              <span className="shrink-0 tabular-nums text-white/40">{it.status === "failed" ? `#${it.code}` : formatBytes(it.size)}</span>
            </li>
          ))}
        </ul>

        {finished && (
          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[11px] text-white/75">
            <p className="font-semibold text-white">{j.message}</p>
            {Object.keys(j.byCategory).length > 0 && <p className="mt-1">{Object.entries(j.byCategory).map(([k, v]) => `${isAr ? catAr[k] ?? k : k}: ${v}`).join(" · ")}</p>}
            {j.failedFiles > 0 && <p className="mt-1 text-amber-300">{isAr ? "بعض الملفات فشلت — الأرقام بجانب كل ملف يمكن شرحها من المساعد." : "Some files failed — ask the assistant to explain the codes."}</p>}
          </div>
        )}

        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {j.active && j.status !== "scanning" && (j.status === "paused" ? (
            <button type="button" onClick={resumeImport} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-black"><Play className="h-3.5 w-3.5" />{isAr ? "استكمال" : "Resume"}</button>
          ) : (
            <button type="button" onClick={pauseImport} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs text-white"><Pause className="h-3.5 w-3.5" />{isAr ? "إيقاف مؤقت" : "Pause"}</button>
          ))}
          {j.active && <button type="button" onClick={cancelImport} className="rounded-full border border-red-400/40 px-4 py-2 text-xs text-red-300 hover:bg-red-500/10">{isAr ? "إلغاء" : "Cancel"}</button>}
          {finished && j.failedFiles + j.items.filter((i) => i.status === "skipped").length > 0 && (
            <button type="button" onClick={() => void retryFailedImports()} className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/90 px-4 py-2 text-xs font-bold text-black"><RotateCcw className="h-3.5 w-3.5" />{isAr ? "إعادة المحاولة" : "Retry failed"}</button>
          )}
          {finished && <button type="button" onClick={dismissImportWindow} className="rounded-full bg-white px-4 py-2 text-xs font-bold text-black">{isAr ? "تم" : "Done"}</button>}
        </div>
      </motion.div>
    </div>
  );
}
