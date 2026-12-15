"use client";

import { PdfViewer } from "./pdf-viewer";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Moon,
  RotateCw,
  Save,
  Search,
  Sun,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import type { MediaFileItem } from "@/lib/types";
import { useMediaStore } from "@/store/use-media-store";
import { formatBytes } from "@/lib/utils";

interface DocumentViewerProps {
  doc: MediaFileItem;
}

function LegacyDocumentViewer({ doc }: DocumentViewerProps) {
  const { playback, resolveMediaUrl, addBookmark, bookmarks } = useMediaStore();
  const isAr = playback.language === "ar";
  const ext = doc.extension.toLowerCase();

  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // PDF state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<{ numPages: number; getPage: (n: number) => Promise<unknown> } | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [pdfScale, setPdfScale] = useState(1.25);
  const [pdfRotation, setPdfRotation] = useState(0);
  const [nightMode, setNightMode] = useState(false);

  // DOCX / Markdown HTML state
  const [richHtml, setRichHtml] = useState("");

  // Spreadsheet state
  const [sheets, setSheets] = useState<Record<string, string[][]>>({});
  const [activeSheet, setActiveSheet] = useState("");
  const [tableFilter, setTableFilter] = useState("");

  // Text / Code state
  const [rawText, setRawText] = useState("");
  const [highlightedHtml, setHighlightedHtml] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [textFilter, setTextFilter] = useState("");

  const docBookmarks = useMemo(() => bookmarks.filter((b) => b.mediaFileId === doc.id), [bookmarks, doc.id]);

  const isPdf = ext === "pdf" || doc.mimeType === "application/pdf";
  const isDocx = ext === "docx";
  const isSheet = ["xlsx", "xls", "csv", "tsv"].includes(ext);
  const isMarkdown = ["md", "markdown"].includes(ext);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setRichHtml("");
    setSheets({});
    setRawText("");
    setHighlightedHtml("");
    setIsEditing(false);
    setPdfPage(1);
    setPdfTotalPages(0);
    pdfDocRef.current = null;

    void (async () => {
      try {
        const resolved = await resolveMediaUrl(doc);
        if (cancelled) return;
        if (!resolved) {
          setError(isAr ? "تعذر فتح المستند" : "Unable to load document");
          setLoading(false);
          return;
        }
        setUrl(resolved);

        if (isPdf) {
          const pdfjs = await import("pdfjs-dist");
          pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
          const res = await fetch(resolved);
          const buf = await res.arrayBuffer();
          const loaded = await pdfjs.getDocument({ data: buf }).promise;
          if (cancelled) return;
          pdfDocRef.current = loaded as unknown as { numPages: number; getPage: (n: number) => Promise<unknown> };
          setPdfTotalPages(loaded.numPages);
          setPdfPage(1);
          setLoading(false);
          return;
        }

        if (isDocx) {
          const [{ default: mammoth }, { default: DOMPurify }] = await Promise.all([
            import("mammoth"),
            import("dompurify"),
          ]);
          const res = await fetch(resolved);
          const arrayBuffer = await res.arrayBuffer();
          const result = await mammoth.convertToHtml({ arrayBuffer });
          if (cancelled) return;
          setRichHtml(DOMPurify.sanitize(result.value));
          setLoading(false);
          return;
        }

        if (isSheet) {
          const XLSX = await import("xlsx");
          const res = await fetch(resolved);
          const arrayBuffer = await res.arrayBuffer();
          const wb = XLSX.read(arrayBuffer, { type: "array" });
          const parsed: Record<string, string[][]> = {};
          for (const name of wb.SheetNames) {
            const ws = wb.Sheets[name];
            const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: "" });
            parsed[name] = rows.slice(0, 500).map((r) => r.map((c) => String(c ?? "")));
          }
          if (cancelled) return;
          setSheets(parsed);
          setActiveSheet(wb.SheetNames[0] || "");
          setLoading(false);
          return;
        }

        // Text / Markdown / Code
        const res = await fetch(resolved);
        const text = await res.text();
        if (cancelled) return;
        setRawText(text);

        if (isMarkdown) {
          const [{ marked }, { default: DOMPurify }] = await Promise.all([
            import("marked"),
            import("dompurify"),
          ]);
          const html = await marked.parse(text);
          if (!cancelled) setRichHtml(DOMPurify.sanitize(html));
        } else {
          const { default: hljs } = await import("highlight.js");
          const out = hljs.getLanguage(ext)
            ? hljs.highlight(text.slice(0, 120000), { language: ext }).value
            : hljs.highlightAuto(text.slice(0, 120000)).value;
          if (!cancelled) setHighlightedHtml(out);
        }
        setLoading(false);
      } catch (err) {
        console.error("DocumentViewer error:", err);
        if (!cancelled) {
          setError(isAr ? "تعذر معاينة هذا المستند — يمكنك تنزيله مباشرة." : "Could not preview this document — download it directly.");
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [doc, ext, isAr, isDocx, isMarkdown, isPdf, isSheet, resolveMediaUrl]);

  // Render active PDF page onto Canvas
  useEffect(() => {
    if (!isPdf || !pdfDocRef.current || !canvasRef.current || pdfTotalPages === 0) return;
    let cancelled = false;
    void (async () => {
      try {
        const page = (await pdfDocRef.current!.getPage(pdfPage)) as {
          getViewport: (opts: { scale: number; rotation: number }) => { width: number; height: number };
          render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => {
            promise: Promise<void>;
          };
        };
        if (cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({ scale: pdfScale, rotation: pdfRotation });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport }).promise;
      } catch {
        // ignore cancelled render
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isPdf, pdfPage, pdfScale, pdfRotation, pdfTotalPages]);

  const handleSaveText = async () => {
    if (doc.storageMode !== "vault") {
      toast.info(isAr ? "التحرير المباشر متاح لملفات الخزنة الدائمة" : "Direct save works for Vault files");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/media/${encodeURIComponent(doc.id)}/stream`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: rawText }),
      });
      if (res.ok) {
        toast.success(isAr ? "تم حفظ التعديلات بنجاح!" : "Document saved!");
        setIsEditing(false);
        if (isMarkdown) {
          const [{ marked }, { default: DOMPurify }] = await Promise.all([import("marked"), import("dompurify")]);
          setRichHtml(DOMPurify.sanitize(await marked.parse(rawText)));
        } else {
          const { default: hljs } = await import("highlight.js");
          setHighlightedHtml(hljs.highlightAuto(rawText.slice(0, 120000)).value);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const activeSheetRows = useMemo(() => {
    const rows = sheets[activeSheet] || [];
    if (!tableFilter.trim()) return rows;
    const q = tableFilter.toLowerCase();
    return rows.filter((r, i) => i === 0 || r.some((cell) => cell.toLowerCase().includes(q)));
  }, [sheets, activeSheet, tableFilter]);

  return (
    <div className="flex flex-col rounded-2xl border border-white/10 bg-[#1a1a1a] overflow-hidden shadow-2xl min-h-[520px]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#202020] px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{doc.title}</h3>
            <p className="text-[11px] text-white/50">
              {ext.toUpperCase()} · {formatBytes(doc.sizeBytes)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isPdf && pdfTotalPages > 0 && (
            <>
              <div className="flex items-center gap-1 rounded-lg bg-black/40 px-2 py-1 text-xs" dir="ltr">
                <button
                  type="button"
                  disabled={pdfPage <= 1}
                  onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                  className="p-0.5 text-white/80 hover:text-white disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-mono tabular-nums px-1">
                  {pdfPage} / {pdfTotalPages}
                </span>
                <button
                  type="button"
                  disabled={pdfPage >= pdfTotalPages}
                  onClick={() => setPdfPage((p) => Math.min(pdfTotalPages, p + 1))}
                  className="p-0.5 text-white/80 hover:text-white disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPdfScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))}
                className="rounded-lg bg-white/8 p-1.5 text-white/80 hover:bg-white/15"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="text-[11px] font-mono text-white/70">{Math.round(pdfScale * 100)}%</span>
              <button
                type="button"
                onClick={() => setPdfScale((s) => Math.min(2.8, Number((s + 0.2).toFixed(2))))}
                className="rounded-lg bg-white/8 p-1.5 text-white/80 hover:bg-white/15"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPdfRotation((r) => (r + 90) % 360)}
                className="rounded-lg bg-white/8 p-1.5 text-white/80 hover:bg-white/15"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setNightMode((v) => !v)}
                title={isAr ? "وضع القراءة الليلي" : "Night reading mode"}
                className={`rounded-lg p-1.5 ${nightMode ? "bg-sky-500/30 text-sky-200" : "bg-white/8 text-white/80 hover:bg-white/15"}`}
              >
                {nightMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => void addBookmark(doc.id, `${isAr ? "صفحة" : "Page"} ${pdfPage}`, 0, pdfPage)}
                title={isAr ? "حفظ علامة لهذه الصفحة" : "Bookmark this page"}
                className="rounded-lg bg-white/8 p-1.5 text-white/80 hover:bg-white/15"
              >
                <Bookmark className="h-4 w-4" />
              </button>
            </>
          )}

          {!isPdf && !isDocx && !isSheet && (
            <>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(rawText);
                  toast.success(isAr ? "تم نسخ النص" : "Copied text");
                }}
                className="rounded-lg bg-white/8 p-1.5 text-white/80 hover:bg-white/15"
              >
                <Copy className="h-4 w-4" />
              </button>
              {doc.storageMode === "vault" && (
                <button
                  type="button"
                  onClick={() => (isEditing ? void handleSaveText() : setIsEditing(true))}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-black hover:bg-white/90"
                >
                  {isEditing ? <Save className="h-3.5 w-3.5" /> : <Edit3 className="h-3.5 w-3.5" />}
                  {isEditing ? (isAr ? "حفظ" : "Save") : (isAr ? "تحرير" : "Edit")}
                </button>
              )}
              {isEditing && (
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white/80"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {isAr ? "معاينة" : "Preview"}
                </button>
              )}
            </>
          )}

          {url && (
            <a
              href={doc.storageMode === "vault" ? `${url}?download=1` : url}
              download={doc.originalName}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-white/85 hover:bg-white/15"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isAr ? "تنزيل" : "Download"}</span>
            </a>
          )}
        </div>
      </div>

      {/* PDF page bookmarks strip */}
      {isPdf && docBookmarks.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-black/25 px-4 py-1.5 text-xs">
          <Bookmark className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          {docBookmarks.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => b.pageNumber && setPdfPage(b.pageNumber)}
              className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-white/85 hover:bg-white/20"
            >
              {b.label}
            </button>
          ))}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-auto scrollbar-thin bg-[#121212] p-4 max-h-[68vh]">
        {loading ? (
          <div className="flex h-64 items-center justify-center text-xs text-white/60">
            {isAr ? "جارٍ فتح ومعالجة المستند..." : "Rendering document..."}
          </div>
        ) : error ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-center text-xs text-white/65">
            <FileText className="h-8 w-8 text-white/30" />
            <p>{error}</p>
          </div>
        ) : isPdf ? (
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              className="max-w-full h-auto rounded-lg shadow-2xl transition-all"
              style={{ filter: nightMode ? "invert(0.92) hue-rotate(180deg)" : "none" }}
            />
          </div>
        ) : isDocx ? (
          <div
            className="mx-auto max-w-3xl rounded-xl bg-white p-6 sm:p-10 text-neutral-900 shadow-xl leading-relaxed space-y-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_p]:mb-3 [&_table]:w-full [&_td]:border [&_td]:p-2"
            dangerouslySetInnerHTML={{ __html: richHtml }}
          />
        ) : isSheet ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {Object.keys(sheets).map((sName) => (
                  <button
                    key={sName}
                    type="button"
                    onClick={() => setActiveSheet(sName)}
                    className={`rounded-lg px-3 py-1 text-xs font-medium ${
                      activeSheet === sName ? "bg-white text-black" : "bg-white/10 text-white/75 hover:bg-white/15"
                    }`}
                  >
                    {sName}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/45" />
                <input
                  type="text"
                  value={tableFilter}
                  onChange={(e) => setTableFilter(e.target.value)}
                  placeholder={isAr ? "تصفية الجدول..." : "Filter rows..."}
                  className="rounded-lg border border-white/15 bg-black/40 ps-8 pe-3 py-1 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-xs border-collapse">
                <tbody>
                  {activeSheetRows.map((row, ri) => (
                    <tr
                      key={ri}
                      className={ri === 0 ? "bg-white/10 font-semibold text-white" : "border-t border-white/5 text-white/80 hover:bg-white/5"}
                    >
                      <td className="px-2.5 py-1.5 text-[10px] text-white/35 font-mono border-e border-white/5">{ri + 1}</td>
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-3 py-1.5 border-e border-white/5 whitespace-nowrap max-w-[260px] truncate">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : isEditing ? (
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="w-full min-h-[420px] rounded-xl border border-white/15 bg-black/50 p-4 font-mono text-xs text-white leading-relaxed focus:outline-none focus:border-sky-400"
            dir="auto"
          />
        ) : isMarkdown ? (
          <div
            className="mx-auto max-w-3xl rounded-xl border border-white/10 bg-[#18181b] p-6 sm:p-8 text-sm text-white/90 leading-relaxed space-y-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-white [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-white [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1.5 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-black/60 [&_pre]:p-4 [&_a]:text-sky-400 [&_ul]:list-disc [&_ul]:ps-5"
            dangerouslySetInnerHTML={{ __html: richHtml }}
          />
        ) : (
          <div className="space-y-2">
            <div className="flex justify-end">
              <input
                type="text"
                value={textFilter}
                onChange={(e) => setTextFilter(e.target.value)}
                placeholder={isAr ? "بحث داخل النص..." : "Filter lines..."}
                className="rounded-lg border border-white/10 bg-black/40 px-3 py-1 text-xs text-white focus:outline-none"
              />
            </div>
            {textFilter.trim() ? (
              <pre className="overflow-x-auto rounded-xl bg-[#0d1117] p-4 font-mono text-xs leading-relaxed text-white/90" dir="auto">
                {rawText
                  .split(/\r?\n/)
                  .map((line, i) => ({ line, i: i + 1 }))
                  .filter((x) => x.line.toLowerCase().includes(textFilter.toLowerCase()))
                  .map((x) => `${String(x.i).padStart(4, " ")} | ${x.line}`)
                  .join("\n")}
              </pre>
            ) : (
              <pre className="overflow-x-auto rounded-xl bg-[#0d1117] p-4 font-mono text-xs leading-relaxed" dir="auto">
                <code dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function DocumentViewer({ doc }: DocumentViewerProps) {
  if (doc.extension.toLowerCase() === "pdf" || doc.mimeType === "application/pdf") return <PdfViewer doc={doc} />;
  return <LegacyDocumentViewer doc={doc} />;
}
