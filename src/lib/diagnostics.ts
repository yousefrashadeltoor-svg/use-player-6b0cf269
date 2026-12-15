"use client";

/**
 * USE PLAYER — نظام تشخيص الأخطاء.
 * كل خطأ يحصل على رقم واضح (6 خانات: عملية + مرحلة + سبب) ورقم مرجعي للحادثة،
 * وتُحفظ التفاصيل التقنية (بدون محتوى الملفات) في IndexedDB ليتعرف عليها المساعد لاحقاً.
 */

import { STORES, idbGetAll, idbPut, idbDeleteMany } from "@/lib/local-api/idb";

export const APP_VERSION = "2.0.0";

export type DiagOp =
  | "playback" | "import" | "storage" | "fs" | "render" | "export"
  | "download" | "links" | "docs" | "ocr" | "ai" | "backup" | "perf";

const OP_CODES: Record<DiagOp, string> = {
  playback: "10", import: "11", storage: "12", fs: "13", render: "14", export: "15",
  download: "16", links: "17", docs: "18", ocr: "19", ai: "20", backup: "21", perf: "22",
};

export const OP_LABELS_AR: Record<DiagOp, string> = {
  playback: "التشغيل", import: "الاستيراد", storage: "التخزين", fs: "الوصول إلى ملفات الجهاز", render: "العرض",
  export: "التصدير", download: "التحميل", links: "الروابط الخارجية", docs: "معالجة المستندات", ocr: "استخراج النص OCR",
  ai: "المساعد الذكي", backup: "النسخ الاحتياطي", perf: "الأداء والذاكرة",
};

const REASONS: Array<[RegExp, string, string, string]> = [
  [/NotFoundError|ENOENT|not found|missing/i, "01", "الملف أو المسار غير موجود (نُقل أو حُذف أو أُعيدت تسميته)", "certain"],
  [/NotAllowedError|permission|denied/i, "02", "الصلاحية غير ممنوحة أو سُحبت", "certain"],
  [/QuotaExceeded|quota|full/i, "03", "مساحة التخزين ممتلئة", "certain"],
  [/AbortError|cancel|abort/i, "04", "أُلغيت العملية", "certain"],
  [/SecurityError/i, "05", "قيد أمان في المتصفح", "likely"],
  [/TypeError/i, "06", "قيمة أو واجهة غير متوقعة", "likely"],
  [/NotReadableError|read/i, "07", "تعذرت قراءة الملف (قيد من نظام التشغيل أو الملف قيد الاستخدام)", "likely"],
  [/Encoding|decode|codec|unsupported/i, "08", "صيغة أو ترميز غير مدعوم", "likely"],
  [/network|fetch|offline|Failed to fetch/i, "09", "مشكلة اتصال بالشبكة", "likely"],
];

export interface DiagnosticRecord {
  id: string; // رقم الحادثة المرجعي INC-XXXXXX
  code: string; // رقم الخطأ 6 خانات
  op: DiagOp;
  stage: string;
  detail: string;
  reasonText: string;
  certainty: "certain" | "likely" | "unknown";
  exceptionName: string;
  exceptionMessage: string;
  at: string;
  appVersion: string;
  env: Record<string, unknown>;
  context: Record<string, unknown>;
}

function stageCode(stage: string): string {
  let h = 0;
  for (let i = 0; i < stage.length; i++) h = (h * 31 + stage.charCodeAt(i)) % 97;
  return String(h).padStart(2, "0");
}

async function collectEnv(): Promise<Record<string, unknown>> {
  const env: Record<string, unknown> = {
    ua: typeof navigator !== "undefined" ? navigator.userAgent : "n/a",
    lang: typeof navigator !== "undefined" ? navigator.language : "n/a",
    online: typeof navigator !== "undefined" ? navigator.onLine : null,
    secureContext: typeof window !== "undefined" ? window.isSecureContext : null,
    protocol: typeof location !== "undefined" ? location.protocol : null,
    opfs: typeof navigator !== "undefined" && !!navigator.storage?.getDirectory,
    fsAccess: typeof window !== "undefined" && "showDirectoryPicker" in window,
  };
  try {
    const est = await navigator.storage?.estimate?.();
    env.storageUsage = est?.usage ?? null;
    env.storageQuota = est?.quota ?? null;
    env.persisted = await navigator.storage?.persisted?.();
  } catch {
    /* ignore */
  }
  const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  if (perfMem) env.jsHeapMB = Math.round(perfMem.usedJSHeapSize / 1048576);
  return env;
}

export async function reportError(
  op: DiagOp,
  stage: string,
  err: unknown,
  context: Record<string, unknown> = {}
): Promise<DiagnosticRecord> {
  const name = err instanceof Error ? err.name : typeof err === "string" ? "Error" : "UnknownError";
  const message = err instanceof Error ? err.message : String(err);
  const hay = `${name} ${message}`;
  const hit = REASONS.find(([re]) => re.test(hay));
  const rec: DiagnosticRecord = {
    id: `INC-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    code: `${OP_CODES[op]}${stageCode(stage)}${hit ? hit[1] : "99"}`,
    op,
    stage,
    detail: message.slice(0, 300),
    reasonText: hit ? hit[2] : "سبب غير مصنّف",
    certainty: hit ? (hit[3] as "certain" | "likely") : "unknown",
    exceptionName: name,
    exceptionMessage: message.slice(0, 300),
    at: new Date().toISOString(),
    appVersion: APP_VERSION,
    env: await collectEnv(),
    context: sanitizeContext(context),
  };
  try {
    await idbPut(STORES.diagnostics, rec);
    const all = await idbGetAll<DiagnosticRecord>(STORES.diagnostics);
    if (all.length > 200) {
      const old = all.sort((a, b) => a.at.localeCompare(b.at)).slice(0, all.length - 200);
      await idbDeleteMany(STORES.diagnostics, old.map((o) => o.id));
    }
  } catch {
    /* ignore */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("useplayer:diagnostic", { detail: rec }));
  return rec;
}

/** لا نسجل محتوى الملفات؛ فقط أسماء/أحجام/أنواع مختصرة. */
function sanitizeContext(ctx: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(ctx)) {
    if (typeof v === "string") out[k] = v.slice(0, 160);
    else if (typeof v === "number" || typeof v === "boolean" || v === null) out[k] = v;
    else out[k] = String(v).slice(0, 80);
  }
  return out;
}

export async function listDiagnostics(): Promise<DiagnosticRecord[]> {
  const all = await idbGetAll<DiagnosticRecord>(STORES.diagnostics);
  return all.sort((a, b) => b.at.localeCompare(a.at));
}

export async function findDiagnostic(codeOrRef: string): Promise<DiagnosticRecord | null> {
  const needle = codeOrRef.trim().toUpperCase();
  const all = await listDiagnostics();
  return all.find((d) => d.id === needle || d.code === needle) ?? null;
}

export function formatDiagnosticForAi(d: DiagnosticRecord): string {
  return `خطأ ${d.code} (${d.id}) — العملية: ${OP_LABELS_AR[d.op]} — المرحلة: ${d.stage} — السبب: ${d.reasonText} [${
    d.certainty === "certain" ? "مؤكد" : d.certainty === "likely" ? "محتمل" : "غير مؤكد"
  }] — الاستثناء: ${d.exceptionName}: ${d.exceptionMessage}`;
}

/** اشرح الخطأ: يرسل طلباً إلى المساعد. */
export function explainErrorWithAi(d: DiagnosticRecord) {
  window.dispatchEvent(new CustomEvent("useplayer:explain-error", { detail: { code: d.code } }));
}

export function installGlobalErrorCapture() {
  if (typeof window === "undefined") return;
  const w = window as unknown as { __upDiag?: boolean };
  if (w.__upDiag) return;
  w.__upDiag = true;
  window.addEventListener("unhandledrejection", (e) => {
    void reportError("perf", "unhandled-rejection", e.reason ?? "unhandled");
  });
  window.addEventListener("error", (e) => {
    void reportError("render", "window-error", e.error ?? e.message);
  });
}
