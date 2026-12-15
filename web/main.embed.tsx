/**
 * نسخة «USE PLAYER.html» المستقلة: كل الموارد داخل الملف (قوالب الفيديو الأصلية + عامل PDF.js).
 * لا طلبات شبكة ولا CDN ولا خادم.
 */
import pdfWorkerDataUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

declare global {
  interface Window {
    __USE_PLAYER_EMBEDDED__?: boolean;
    __SKIN_LOADERS__?: Record<string, () => Promise<string>>;
    __PDF_WORKER_SRC__?: string;
  }
}

window.__USE_PLAYER_EMBEDDED__ = true;
window.__SKIN_LOADERS__ = import.meta.glob("../public/skins/video/**/*.html", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;

try {
  const b64 = pdfWorkerDataUrl.split(",")[1];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  window.__PDF_WORKER_SRC__ = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
} catch (e) {
  console.warn("PDF worker embed failed", e);
}

void import("./main");
