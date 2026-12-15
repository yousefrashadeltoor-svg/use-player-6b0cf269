"use client";

/**
 * USE PLAYER — قارئ PDF احترافي (PDF.js).
 * - طبقة نص حقيقية (TextLayer) فوق كل صفحة: تحديد ونسخ وبحث بدقة حتى عند التكبير.
 * - إعادة رسم الصفحة بالدقة المناسبة لكل مستوى تكبير (DPR-aware) بدل تكبير صورة منخفضة الجودة.
 * - رسم تدريجي (تحميل الصفحات القريبة فقط وتحرير البعيدة) لتفادي الانهيار مع الملفات الكبيرة.
 * - تكبير بعجلة الماوس (Ctrl) وبإصبعين، ملاءمة العرض/الصفحة، انتقال لرقم صفحة، بحث، تدوير، وضع ليلي،
 *   وضع مستمر/منفصل، معاينات مصغرة، إشارات مرجعية، وحفظ آخر موضع قراءة.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Bookmark, ChevronLeft, ChevronRight, Columns2, FileText, Maximize2, Moon, RotateCw, Search, StretchHorizontal, X, ZoomIn, ZoomOut, PanelLeft, Rows3 } from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { assetUrl } from "@/lib/skin-loader";
import type { MediaFileItem } from "@/lib/types";
import { reportError } from "@/lib/diagnostics";

declare global {
  interface Window {
    __PDF_WORKER_SRC__?: string;
  }
}

type PdfJs = typeof import("pdfjs-dist");
interface PdfPageProxy {
  getViewport(o: { scale: number; rotation?: number }): { width: number; height: number; scale: number };
  render(o: { canvasContext: CanvasRenderingContext2D; canvas: HTMLCanvasElement; viewport: unknown }): { promise: Promise<void>; cancel(): void };
  streamTextContent(): ReadableStream;
  getTextContent(): Promise<{ items: Array<{ str?: string }> }>;
  cleanup(): void;
}
interface PdfDoc {
  numPages: number;
  getPage(n: number): Promise<PdfPageProxy>;
  destroy(): Promise<void>;
}

let pdfjsPromise: Promise<PdfJs> | null = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((m) => {
      m.GlobalWorkerOptions.workerSrc = (typeof window !== "undefined" && window.__PDF_WORKER_SRC__) || assetUrl("pdf.worker.min.mjs");
      return m;
    });
  }
  return pdfjsPromise;
}

const MAX_CANVAS_PIXELS = 16_000_000;

function PageView({
  doc, pageNo, scale, rotation, baseSize, active, query, onSize, night,
}: {
  doc: PdfDoc; pageNo: number; scale: number; rotation: number; baseSize: { w: number; h: number }; active: boolean; query: string;
  onSize: (n: number, w: number, h: number) => void; night: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [noText, setNoText] = useState(false);
  const size = baseSize;
  const w = Math.round(size.w * scale);
  const h = Math.round(size.h * scale);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => setNear(e[0].isIntersecting), { rootMargin: "1400px 0px 1400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near && !active) {
      // حرّر الذاكرة للصفحات البعيدة
      const c = canvasRef.current;
      if (c) { c.width = 0; c.height = 0; }
      if (textRef.current) textRef.current.replaceChildren();
      return;
    }
    let dead = false;
    let renderTask: { cancel(): void } | null = null;
    let textLayer: { cancel(): void } | null = null;
    const t = setTimeout(async () => {
      try {
        const pdfjs = await loadPdfjs();
        const page = await doc.getPage(pageNo);
        if (dead) return;
        const natural = page.getViewport({ scale: 1, rotation });
        onSize(pageNo, natural.width, natural.height);
        const viewport = page.getViewport({ scale, rotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        let ratio = dpr;
        if (viewport.width * viewport.height * ratio * ratio > MAX_CANVAS_PIXELS) ratio = Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height));
        const canvas = canvasRef.current;
        if (!canvas) return;
        const off = document.createElement("canvas");
        off.width = Math.floor(viewport.width * ratio);
        off.height = Math.floor(viewport.height * ratio);
        const ctx = off.getContext("2d", { alpha: false });
        if (!ctx) return;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        const rt = page.render({ canvasContext: ctx, canvas: off, viewport });
        renderTask = rt;
        await rt.promise;
        if (dead) return;
        canvas.width = off.width;
        canvas.height = off.height;
        canvas.getContext("2d")!.drawImage(off, 0, 0);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        const tl = textRef.current;
        if (tl) {
          tl.replaceChildren();
          tl.style.setProperty("--scale-factor", String(viewport.scale));
          tl.style.setProperty("--total-scale-factor", String(viewport.scale));
          tl.style.width = `${viewport.width}px`;
          tl.style.height = `${viewport.height}px`;
          const layer = new (pdfjs as unknown as { TextLayer: new (o: unknown) => { render(): Promise<void>; cancel(): void } }).TextLayer({
            textContentSource: page.streamTextContent(),
            container: tl,
            viewport,
          });
          textLayer = layer;
          await layer.render();
          if (dead) return;
          setNoText(tl.childElementCount === 0);
          applyHighlight(tl, query);
        }
      } catch (e) {
        if ((e as { name?: string })?.name === "RenderingCancelledException") return;
        void reportError("docs", "pdf-render-page", e, { page: pageNo });
      }
    }, 90);
    return () => {
      dead = true;
      clearTimeout(t);
      renderTask?.cancel();
      textLayer?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, active, scale, rotation, doc, pageNo]);

  useEffect(() => {
    if (textRef.current) applyHighlight(textRef.current, query);
  }, [query]);

  return (
    <div ref={wrapRef} data-page={pageNo} className="relative mx-auto mb-3 shrink-0 bg-white shadow-[0_6px_28px_rgba(0,0,0,.45)]" style={{ width: w, height: h, filter: night ? "invert(1) hue-rotate(180deg)" : undefined }}>
      <canvas ref={canvasRef} className="absolute inset-0 block" />
      <div ref={textRef} className="pdf-text-layer" />
      {noText && near && (
        <span className="absolute bottom-1 start-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] text-white/80">صفحة ممسوحة ضوئياً (لا توجد طبقة نصية)</span>
      )}
    </div>
  );
}

function applyHighlight(container: HTMLElement, query: string) {
  const q = query.trim().toLowerCase();
  container.querySelectorAll("span").forEach((sp) => {
    const hit = q.length > 0 && (sp.textContent || "").toLowerCase().includes(q);
    sp.classList.toggle("pdf-hl", hit);
  });
}

function Thumb({ doc, pageNo, current, onGo }: { doc: PdfDoc; pageNo: number; current: boolean; onGo: (n: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let done = false;
    const io = new IntersectionObserver(async (e) => {
      if (!e[0].isIntersecting || done) return;
      done = true;
      try {
        const page = await doc.getPage(pageNo);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: 110 / base.width });
        const c = ref.current;
        if (!c) return;
        c.width = vp.width;
        c.height = vp.height;
        const ctx = c.getContext("2d");
        if (ctx) await page.render({ canvasContext: ctx, canvas: c, viewport: vp }).promise;
      } catch { /* ignore */ }
    }, { rootMargin: "200px" });
    io.observe(box);
    return () => io.disconnect();
  }, [doc, pageNo]);
  return (
    <button ref={boxRef} type="button" onClick={() => onGo(pageNo)} className={`mb-2 flex w-full min-h-[120px] flex-col items-center gap-1 rounded-lg p-1.5 transition-colors ${current ? "bg-sky-500/20 ring-1 ring-sky-400" : "hover:bg-white/5"}`}>
      <canvas ref={ref} className="max-w-full bg-white" />
      <span className="text-[10px] text-white/60">{pageNo}</span>
    </button>
  );
}

export function PdfViewer({ doc: media }: { doc: MediaFileItem }) {
  const { playback, resolveMediaUrl, addBookmark, bookmarks, updateMedia } = useMediaStore();
  const isAr = playback.language === "ar";
  const [pdf, setPdf] = useState<PdfDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [scale, setScale] = useState(1.2);
  const [rotation, setRotation] = useState(0);
  const [page, setPage] = useState(Math.max(1, Math.round(media.lastPositionSec) || 1));
  const [pageInput, setPageInput] = useState(String(page));
  const [night, setNight] = useState(false);
  const [mode, setMode] = useState<"continuous" | "single">("continuous");
  const [thumbs, setThumbs] = useState(false);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<number[]>([]);
  const [matchIdx, setMatchIdx] = useState(0);
  const [searching, setSearching] = useState(false);
  const [sizes, setSizes] = useState<Record<number, { w: number; h: number }>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstSize = sizes[1] ?? { w: 612, h: 792 };

  // تحميل المستند
  useEffect(() => {
    let dead = false;
    let loaded: PdfDoc | null = null;
    setLoading(true);
    setErr(null);
    setPdf(null);
    (async () => {
      try {
        const url = await resolveMediaUrl(media);
        if (!url) throw new Error("NotFoundError: pdf source unavailable");
        const pdfjs = await loadPdfjs();
        const task = pdfjs.getDocument({ url, useSystemFonts: true });
        loaded = (await task.promise) as unknown as PdfDoc;
        if (dead) { void loaded.destroy(); return; }
        const p1 = await loaded.getPage(1);
        const vp = p1.getViewport({ scale: 1 });
        setSizes({ 1: { w: vp.width, h: vp.height } });
        setPdf(loaded);
        // ملاءمة العرض مبدئياً
        const cw = (scrollRef.current?.clientWidth ?? 800) - 24;
        setScale(Math.max(0.5, Math.min(2.2, cw / vp.width)));
      } catch (e) {
        const rec = await reportError("docs", "pdf-load", e, { id: media.id, size: media.sizeBytes });
        if (!dead) setErr(`${isAr ? "تعذر فتح الـPDF" : "Cannot open PDF"} — ${rec.code}`);
      } finally {
        if (!dead) setLoading(false);
      }
    })();
    return () => { dead = true; void loaded?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media.id]);

  const total = pdf?.numPages ?? 0;

  const onSize = useCallback((n: number, w: number, h: number) => {
    setSizes((s) => (s[n] && Math.abs(s[n].w - w) < 0.5 && Math.abs(s[n].h - h) < 0.5 ? s : { ...s, [n]: { w, h } }));
  }, []);

  // تتبع الصفحة الحالية من التمرير
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !pdf || mode !== "continuous") return;
    const io = new IntersectionObserver((entries) => {
      let best: { n: number; r: number } | null = null;
      for (const e of entries) if (e.isIntersecting && (!best || e.intersectionRatio > best.r)) best = { n: Number((e.target as HTMLElement).dataset.page), r: e.intersectionRatio };
      if (best && best.r > 0.25) { setPage(best.n); setPageInput(String(best.n)); }
    }, { root, threshold: [0.25, 0.5, 0.75] });
    root.querySelectorAll("[data-page]").forEach((el) => io.observe(el));
    const mo = new MutationObserver(() => root.querySelectorAll("[data-page]").forEach((el) => io.observe(el)));
    mo.observe(root, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [pdf, mode, scale]);

  // حفظ آخر موضع قراءة
  useEffect(() => {
    if (!pdf) return;
    const t = setTimeout(() => void fetch(`/api/media/${encodeURIComponent(media.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lastPositionSec: page }) }), 1200);
    return () => clearTimeout(t);
  }, [page, pdf, media.id]);

  // استعادة آخر موضع بعد التحميل
  const restored = useRef(false);
  useEffect(() => {
    if (!pdf || restored.current) return;
    restored.current = true;
    const t = setTimeout(() => goTo(Math.max(1, Math.min(total, Math.round(media.lastPositionSec) || 1)), false), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf]);

  const goTo = useCallback((n: number, smooth = true) => {
    const target = Math.max(1, Math.min(total || 1, n));
    setPage(target);
    setPageInput(String(target));
    if (mode === "continuous") scrollRef.current?.querySelector(`[data-page="${target}"]`)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    else scrollRef.current?.scrollTo({ top: 0 });
  }, [total, mode]);

  // تكبير بعجلة الماوس + إصبعين
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const clamp = (v: number) => Math.max(0.25, Math.min(5, v));
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setScale((s) => clamp(s * (e.deltaY < 0 ? 1.1 : 0.9)));
    };
    const pts = new Map<number, { x: number; y: number }>();
    let startDist = 0;
    let startScale = 1;
    const dist = () => { const [a, b] = Array.from(pts.values()); return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { startDist = dist(); setScale((s) => { startScale = s; return s; }); } };
    const move = (e: PointerEvent) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2 && startDist > 0) setScale(clamp(startScale * (dist() / startDist))); };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); if (pts.size < 2) startDist = 0; };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [pdf]);

  const fitWidth = () => { const cw = (scrollRef.current?.clientWidth ?? 800) - 24; const w = rotation % 180 ? firstSize.h : firstSize.w; setScale(Math.max(0.25, Math.min(5, cw / w))); };
  const fitPage = () => { const r = scrollRef.current; if (!r) return; const w = rotation % 180 ? firstSize.h : firstSize.w; const h = rotation % 180 ? firstSize.w : firstSize.h; setScale(Math.max(0.25, Math.min(5, Math.min((r.clientWidth - 24) / w, (r.clientHeight - 24) / h)))); };

  // بحث داخل المستند (نص حقيقي)
  const runSearch = useCallback(async (q: string) => {
    setQuery(q);
    setMatches([]);
    setMatchIdx(0);
    if (!pdf || q.trim().length < 2) return;
    setSearching(true);
    const found: number[] = [];
    const needle = q.trim().toLowerCase();
    for (let n = 1; n <= pdf.numPages; n++) {
      try {
        const pg = await pdf.getPage(n);
        const tc = await pg.getTextContent();
        if (tc.items.map((i) => i.str ?? "").join(" ").toLowerCase().includes(needle)) found.push(n);
        pg.cleanup();
      } catch { /* ignore */ }
      if (n % 10 === 0) setMatches([...found]);
    }
    setMatches(found);
    setSearching(false);
    if (found[0]) goTo(found[0]);
    else toast.info(isAr ? "لا توجد نتائج" : "No results");
  }, [pdf, goTo, isAr]);

  const pageList = useMemo(() => (mode === "continuous" ? Array.from({ length: total }, (_, i) => i + 1) : [page]), [mode, total, page]);
  const pageBookmarks = bookmarks.filter((b) => b.mediaFileId === media.id && b.pageNumber);

  const btn = "rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white disabled:opacity-30";

  if (loading) return <div className="flex h-[60vh] items-center justify-center text-xs text-white/50">{isAr ? "جارٍ فتح المستند…" : "Opening document…"}</div>;
  if (err || !pdf) return <div className="flex h-[40vh] flex-col items-center justify-center gap-2 text-sm text-red-300"><FileText className="h-8 w-8" />{err}</div>;

  return (
    <div className="flex h-[78vh] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101012]">
      <div className="flex flex-wrap items-center gap-1 border-b border-white/10 bg-[#17171a] px-2 py-1.5" dir="ltr">
        <button type="button" className={btn} onClick={() => setThumbs((v) => !v)} title={isAr ? "المعاينات" : "Thumbnails"}><PanelLeft className="h-4 w-4" /></button>
        <button type="button" className={btn} disabled={page <= 1} onClick={() => goTo(page - 1)}><ChevronLeft className="h-4 w-4" /></button>
        <input value={pageInput} onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => e.key === "Enter" && goTo(parseInt(pageInput || "1", 10))} className="h-7 w-12 rounded-md border border-white/10 bg-black/40 text-center text-xs text-white outline-none focus:border-sky-400" aria-label="page" />
        <span className="text-xs text-white/50">/ {total}</span>
        <button type="button" className={btn} disabled={page >= total} onClick={() => goTo(page + 1)}><ChevronRight className="h-4 w-4" /></button>
        <span className="mx-1 h-4 w-px bg-white/10" />
        <button type="button" className={btn} onClick={() => setScale((s) => Math.max(0.25, s / 1.15))}><ZoomOut className="h-4 w-4" /></button>
        <span className="w-12 text-center text-[11px] tabular-nums text-white/70">{Math.round(scale * 100)}%</span>
        <button type="button" className={btn} onClick={() => setScale((s) => Math.min(5, s * 1.15))}><ZoomIn className="h-4 w-4" /></button>
        <button type="button" className={btn} onClick={fitWidth} title={isAr ? "ملاءمة العرض" : "Fit width"}><StretchHorizontal className="h-4 w-4" /></button>
        <button type="button" className={btn} onClick={fitPage} title={isAr ? "ملاءمة الصفحة" : "Fit page"}><Maximize2 className="h-4 w-4" /></button>
        <button type="button" className={btn} onClick={() => setRotation((r) => (r + 90) % 360)} title={isAr ? "تدوير" : "Rotate"}><RotateCw className="h-4 w-4" /></button>
        <button type="button" className={`${btn} ${night ? "bg-white/15" : ""}`} onClick={() => setNight((v) => !v)} title={isAr ? "الوضع الليلي" : "Night"}><Moon className="h-4 w-4" /></button>
        <button type="button" className={btn} onClick={() => setMode((m) => (m === "continuous" ? "single" : "continuous"))} title={isAr ? "مستمر / منفصل" : "Continuous / single"}>{mode === "continuous" ? <Rows3 className="h-4 w-4" /> : <Columns2 className="h-4 w-4" />}</button>
        <button type="button" className={btn} onClick={() => void addBookmark(media.id, `${isAr ? "صفحة" : "Page"} ${page}`, 0, page)} title={isAr ? "إشارة مرجعية" : "Bookmark"}><Bookmark className="h-4 w-4" /></button>
        <div className="ms-auto flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2">
          <Search className="h-3.5 w-3.5 text-white/40" />
          <input dir="auto" placeholder={isAr ? "بحث في المستند…" : "Search…"} onKeyDown={(e) => e.key === "Enter" && void runSearch((e.target as HTMLInputElement).value)} className="h-7 w-32 bg-transparent text-xs text-white outline-none sm:w-44" />
          {query && (
            <>
              <span className="text-[10px] text-white/50">{searching ? "…" : matches.length ? `${matchIdx + 1}/${matches.length}` : "0"}</span>
              <button type="button" className="text-white/60" onClick={() => { const i = (matchIdx + 1) % Math.max(1, matches.length); setMatchIdx(i); if (matches[i]) goTo(matches[i]); }}><ChevronRight className="h-3.5 w-3.5" /></button>
              <button type="button" className="text-white/60" onClick={() => { setQuery(""); setMatches([]); }}><X className="h-3.5 w-3.5" /></button>
            </>
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        {thumbs && (
          <aside className="hidden w-[140px] shrink-0 overflow-y-auto border-e border-white/10 bg-[#141416] p-2 sm:block" dir="ltr">
            {Array.from({ length: total }, (_, i) => i + 1).map((n) => <Thumb key={n} doc={pdf} pageNo={n} current={n === page} onGo={goTo} />)}
            {pageBookmarks.length > 0 && <p className="mt-2 text-[10px] text-white/40">★ {pageBookmarks.map((b) => b.pageNumber).join(" · ")}</p>}
          </aside>
        )}
        <div ref={scrollRef} className="min-w-0 flex-1 touch-pan-x touch-pan-y overflow-auto bg-[#2a2a2e] p-3" dir="ltr" style={{ touchAction: "pan-x pan-y" }}>
          <div className="mx-auto w-fit min-w-full">
            {pageList.map((n) => {
              const sz = sizes[n] ?? firstSize;
              const rotated = rotation % 180 !== 0 && !sizes[n];
              return <PageView key={n} doc={pdf} pageNo={n} scale={scale} rotation={rotation} baseSize={rotated ? { w: sz.h, h: sz.w } : sz} active={n === page} query={query} onSize={onSize} night={night} />;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
