"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  Accessibility, Bot, Check, Cloud, Database, Download, FileText, Film, HardDrive, Info, Palette, Play, Search, Settings, ShieldAlert, Sparkles, Trash2, Upload, Wrench, X, Cpu, Music2, ScrollText, Languages, Layers,
} from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { usePrefs } from "@/lib/prefs";
import { MUSIC_TEMPLATES, PALETTES, THEMES, VIDEO_SKINS } from "@/lib/themes";
import { APP_VERSION, listDiagnostics, explainErrorWithAi, type DiagnosticRecord, OP_LABELS_AR } from "@/lib/diagnostics";
import { useOfflineReadiness } from "@/lib/offline";
import { getHandleState, refreshHandleStates, removeStoredHandle, requestHandlePermission } from "@/lib/local-fs";
import { formatBytes } from "@/lib/utils";
import { STORES, idbClear, type StoreName } from "@/lib/local-api/idb";
import * as tools from "@/lib/storage-tools";
import { ClassicMusicPreview, HazePreview, PaletteCardPreview, ThemeCardPreview, VideoSkinPreview } from "./previews";
import type { Skin } from "@/components/music-player/haze/types";
import pkg from "../../../package.json";

type SectionId = "general" | "appearance" | "playback" | "ai" | "storage" | "offline" | "accessibility" | "diagnostics" | "danger" | "appdata" | "tech" | "about";

const SECTIONS: Array<{ id: SectionId; ar: string; en: string; icon: React.ComponentType<{ className?: string }>; keywords: string }> = [
  { id: "general", ar: "عام", en: "General", icon: Settings, keywords: "لغة اتجاه اسم افتراضي language reset" },
  { id: "appearance", ar: "المظهر", en: "Appearance", icon: Palette, keywords: "ثيم الوان قوالب مشغل فيديو بصريات اسطوانة theme color template visualizer" },
  { id: "playback", ar: "التشغيل والإيماءات", en: "Playback & gestures", icon: Play, keywords: "ايماءات صوت فيديو خلفية gestures background double tap" },
  { id: "ai", ar: "المساعد الذكي", en: "AI assistant", icon: Bot, keywords: "thinking ذكاء مساعد نبرة" },
  { id: "storage", ar: "التخزين والصلاحيات", en: "Storage & permissions", icon: HardDrive, keywords: "opfs indexeddb صلاحيات مجلدات نسخ احتياطي مفقودة backup" },
  { id: "offline", ar: "العمل دون إنترنت", en: "Offline", icon: Cloud, keywords: "pwa service worker offline كاش" },
  { id: "accessibility", ar: "إمكانية الوصول والأداء", en: "Accessibility & performance", icon: Accessibility, keywords: "حركة خط تباين كثافة motion contrast font performance" },
  { id: "diagnostics", ar: "تشخيص الأخطاء", en: "Diagnostics", icon: ScrollText, keywords: "اخطاء رقم سجل error log" },
  { id: "danger", ar: "الإعدادات الخطرة", en: "Danger zone", icon: ShieldAlert, keywords: "حذف مستعرض تخزين كوكيز indexeddb opfs cookies delete browser" },
  { id: "appdata", ar: "بيانات التطبيق", en: "App data", icon: Database, keywords: "رابط استضافة احصائيات عدد url hosting stats" },
  { id: "tech", ar: "التقنيات المستخدمة", en: "Technologies", icon: Cpu, keywords: "مكتبات تراخيص technologies libraries" },
  { id: "about", ar: "حول التطبيق", en: "About", icon: Info, keywords: "USE PLAYER Joseph MR about" },
];

/* ───────── helpers UI ───────── */

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-sky-500" : "bg-white/15"}`}>
      <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow" style={{ insetInlineStart: on ? 22 : 2 }} />
    </button>
  );
}

function Row({ title, desc, children, kw }: { title: string; desc?: string; children: React.ReactNode; kw?: string }) {
  return (
    <div data-kw={`${title} ${desc ?? ""} ${kw ?? ""}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
      <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-white">{title}</p>{desc && <p className="mt-0.5 text-[11.5px] leading-snug text-white/50">{desc}</p>}</div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-2"><h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-white/40">{title}</h3><div className="space-y-2">{children}</div></section>;
}

function PreviewGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;
}

function Choice({ active, onClick, name, sub, children, aspect = "3/4" }: { active: boolean; onClick: () => void; name: string; sub?: string; children: React.ReactNode; aspect?: string }) {
  return (
    <motion.button type="button" onClick={onClick} whileHover={{ y: -3 }} whileTap={{ scale: 0.97 }} aria-pressed={active}
      className={`group relative overflow-hidden rounded-2xl border text-start transition-colors ${active ? "border-sky-400 ring-2 ring-sky-400/40" : "border-white/10 hover:border-white/30"}`}>
      <div className="relative w-full overflow-hidden bg-black/40" style={{ aspectRatio: aspect }}>{children}</div>
      <div className="flex items-center justify-between gap-1 bg-black/50 px-2.5 py-2">
        <div className="min-w-0"><p className="truncate text-xs font-bold text-white">{name}</p>{sub && <p className="truncate text-[10px] text-white/45">{sub}</p>}</div>
        {active && <Check className="h-4 w-4 shrink-0 text-sky-400" />}
      </div>
    </motion.button>
  );
}

const Btn = ({ children, onClick, danger, disabled }: { children: React.ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) => (
  <button type="button" disabled={disabled} onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${danger ? "bg-red-500/90 text-white hover:bg-red-500" : "bg-white/12 text-white hover:bg-white/20"}`}>{children}</button>
);

/* ───────── Sections ───────── */

function Appearance({ isAr }: { isAr: boolean }) {
  const p = usePrefs();
  const [mixDraft, setMixDraft] = useState<string[]>(p.customMix ?? ["#38bdf8", "#818cf8", "#e879f9", "#fb7185"]);
  const [mixName, setMixName] = useState("");
  return (
    <div className="space-y-6">
      <Group title={isAr ? "الثيمات (تغيّر التصميم نفسه لا الألوان فقط)" : "Themes (structural, not just colors)"}>
        <PreviewGrid>
          {THEMES.map((t) => (
            <Choice key={t.id} active={p.theme === t.id} onClick={() => p.set({ theme: t.id })} name={isAr ? t.ar : t.en} sub={t.desc}><ThemeCardPreview theme={t} /></Choice>
          ))}
        </PreviewGrid>
      </Group>

      <Group title={isAr ? "مجموعات الألوان" : "Color palettes"}>
        <Row title={isAr ? "ألوان ديناميكية من غلاف الملف" : "Dynamic color from the cover"} desc={isAr ? "تتغير ألوان التطبيق تلقائياً مع غلاف ما يعمل الآن" : "App accent follows the playing cover"}>
          <Toggle on={p.dynamicPalette} onChange={(v) => p.set({ dynamicPalette: v })} label="dynamic" />
        </Row>
        <PreviewGrid>
          {PALETTES.map((pal) => (
            <Choice key={pal.id} active={!p.dynamicPalette && !p.customMix && p.palette === pal.id} onClick={() => p.set({ palette: pal.id, customMix: null, dynamicPalette: false })} name={isAr ? pal.ar : pal.en} aspect="4/3"><PaletteCardPreview palette={pal} theme={p.theme} /></Choice>
          ))}
        </PreviewGrid>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <p className="mb-2 text-sm font-semibold text-white">{isAr ? "ميكس مخصص (4 ألوان)" : "Custom mix (4 colors)"}</p>
          <div className="flex flex-wrap items-center gap-2">
            {mixDraft.map((c, i) => <input key={i} type="color" value={c} onChange={(e) => setMixDraft(mixDraft.map((x, k) => (k === i ? e.target.value : x)))} className="h-9 w-9 cursor-pointer rounded-lg border border-white/20 bg-transparent" aria-label={`color ${i + 1}`} />)}
            <div className="h-9 w-24 rounded-lg" style={{ background: `linear-gradient(90deg, ${mixDraft.join(",")})` }} />
            <Btn onClick={() => p.set({ customMix: mixDraft, dynamicPalette: false })}>{isAr ? "تطبيق" : "Apply"}</Btn>
            <input value={mixName} onChange={(e) => setMixName(e.target.value)} placeholder={isAr ? "اسم للحفظ" : "Name"} className="h-9 w-28 rounded-lg border border-white/10 bg-black/40 px-2 text-xs text-white outline-none" />
            <Btn onClick={() => { if (!mixName.trim()) return; p.set({ savedMixes: [...p.savedMixes, { id: String(Date.now()), name: mixName.trim(), colors: mixDraft }] }); setMixName(""); toast.success(isAr ? "تم حفظ الميكس" : "Mix saved"); }}>{isAr ? "حفظ في المفضلة" : "Save"}</Btn>
          </div>
          {p.savedMixes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {p.savedMixes.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 py-1 ps-1 pe-2 text-[11px] text-white/80">
                  <button type="button" onClick={() => p.set({ customMix: m.colors, dynamicPalette: false })} className="h-5 w-12 rounded-full" style={{ background: `linear-gradient(90deg, ${m.colors.join(",")})` }} aria-label={m.name} />{m.name}
                  <button type="button" onClick={() => p.set({ savedMixes: p.savedMixes.filter((x) => x.id !== m.id) })} className="text-white/40 hover:text-red-300"><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>
      </Group>

      <Group title={isAr ? "قوالب مشغل الموسيقى (القوالب الأصلية من مستودعك)" : "Music player templates (originals from your repo)"}>
        <PreviewGrid>
          {MUSIC_TEMPLATES.map((m) => (
            <Choice key={m.id} active={p.musicTemplate === m.id} onClick={() => p.set({ musicTemplate: m.id })} name={isAr ? m.ar : m.en} sub={m.desc}>
              {m.id === "classic" ? <ClassicMusicPreview /> : <HazePreview skin={m.id.slice(5) as Skin} />}
            </Choice>
          ))}
        </PreviewGrid>
      </Group>

      <Group title={isAr ? "أشكال مشغل الفيديو (30 قالباً أصلياً)" : "Video player skins (30 original templates)"}>
        <PreviewGrid>
          {VIDEO_SKINS.map((v) => (
            <Choice key={v.id} active={p.videoSkin === v.id} onClick={() => p.set({ videoSkin: v.id })} name={v.ar} sub={v.pack} aspect="16/10">
              {v.id === "pro" ? <ThemeCardPreview theme={THEMES[0]} /> : <VideoSkinPreview skinId={v.id} />}
            </Choice>
          ))}
        </PreviewGrid>
      </Group>

      <Group title={isAr ? "بصريات الموسيقى" : "Music visuals"}>
        <Row title={isAr ? "المؤثر الصوتي المرئي" : "Audio visualizer"}>
          <select value={p.visualizer} onChange={(e) => p.set({ visualizer: e.target.value as typeof p.visualizer })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white">
            {(["bars", "wave", "spectrum", "rings", "off"] as const).map((v) => <option key={v} value={v}>{({ bars: "أعمدة", wave: "موجات", spectrum: "طيف", rings: "حلقات", off: "إيقاف" } as Record<string, string>)[v]}</option>)}
          </select>
        </Row>
        <Row title={isAr ? "دوران الأسطوانة أثناء التشغيل" : "Spin the disc while playing"}><Toggle on={p.discSpin} onChange={(v) => p.set({ discSpin: v })} label="spin" /></Row>
        <Row title={isAr ? "شكل شريط التقدم" : "Progress bar style"}>
          <select value={p.progressStyle} onChange={(e) => p.set({ progressStyle: e.target.value as typeof p.progressStyle })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white">
            {(["line", "thick", "dots", "wave"] as const).map((v) => <option key={v} value={v}>{({ line: "خط رفيع", thick: "سميك", dots: "نقاط", wave: "موجة" } as Record<string, string>)[v]}</option>)}
          </select>
        </Row>
        <Row title={isAr ? "خلفية المشغل" : "Player background"}>
          <select value={p.bgMode} onChange={(e) => p.set({ bgMode: e.target.value as typeof p.bgMode })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white">
            {(["static", "cover", "animated"] as const).map((v) => <option key={v} value={v}>{({ static: "ثابتة", cover: "من الغلاف", animated: "متحركة" } as Record<string, string>)[v]}</option>)}
          </select>
        </Row>
      </Group>
    </div>
  );
}

function General({ isAr }: { isAr: boolean }) {
  const { playback, updatePlayback } = useMediaStore();
  const p = usePrefs();
  return (
    <div className="space-y-2">
      <Row title={isAr ? "اللغة واتجاه الواجهة" : "Language & direction"} desc={isAr ? "العربية (RTL) أو الإنجليزية (LTR)" : "Arabic (RTL) or English (LTR)"}>
        <div className="flex gap-1.5">{(["ar", "en"] as const).map((l) => <button key={l} type="button" onClick={() => updatePlayback({ language: l }, true)} className={`rounded-full px-3 py-1.5 text-xs ${playback.language === l ? "bg-white text-black" : "bg-white/10 text-white/70"}`}>{l === "ar" ? "العربية" : "English"}</button>)}</div>
      </Row>
      <Row title={isAr ? "اسمك في التحية" : "Your name"}>
        <input defaultValue={playback.userName} onBlur={(e) => updatePlayback({ userName: e.target.value.trim() || "—" }, true)} className="w-36 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white outline-none" />
      </Row>
      <Row title={isAr ? "وجهة الاستيراد الافتراضية" : "Default import destination"} desc={isAr ? "تُستخدم عند السحب والإفلات" : "Used for drag & drop"}>
        <select value={p.importDest} onChange={(e) => p.set({ importDest: e.target.value as typeof p.importDest })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white"><option value="idb">IndexedDB</option><option value="opfs">OPFS</option></select>
      </Row>
      <Row title={isAr ? "استعادة الإعدادات الافتراضية" : "Reset preferences"} desc={isAr ? "لا تحذف ملفاتك ولا مكتبتك" : "Does not touch your files or library"}>
        <Btn danger onClick={() => { p.reset(); toast.success(isAr ? "تمت الاستعادة" : "Reset"); }}>{isAr ? "استعادة" : "Reset"}</Btn>
      </Row>
    </div>
  );
}

function Playback({ isAr }: { isAr: boolean }) {
  const p = usePrefs();
  const g = p.gestures;
  const setG = (k: keyof typeof g, v: boolean) => p.set({ gestures: { ...g, [k]: v } });
  return (
    <div className="space-y-2">
      <Row title={isAr ? "سحب أفقي للتقديم/التأخير" : "Horizontal drag to seek"}><Toggle on={g.seek} onChange={(v) => setG("seek", v)} label="seek" /></Row>
      <Row title={isAr ? "سحب رأسي يمين: الصوت" : "Right vertical drag: volume"}><Toggle on={g.volume} onChange={(v) => setG("volume", v)} label="vol" /></Row>
      <Row title={isAr ? "سحب رأسي يسار: السطوع" : "Left vertical drag: brightness"}><Toggle on={g.brightness} onChange={(v) => setG("brightness", v)} label="bri" /></Row>
      <Row title={isAr ? "ضغطتان جانبيتان: ±10 ثوانٍ" : "Double-tap sides: ±10s"}><Toggle on={g.doubleTap} onChange={(v) => setG("doubleTap", v)} label="dt" /></Row>
      <Row title={isAr ? "سحب بالمنتصف: شريط الفيديوهات" : "Middle drag: video strip"}><Toggle on={g.panel} onChange={(v) => setG("panel", v)} label="panel" /></Row>
      <Row title={isAr ? "مدة القفزة بالضغط المزدوج" : "Double-tap jump"}>
        <select value={p.doubleTapSeconds} onChange={(e) => p.set({ doubleTapSeconds: +e.target.value })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white">{[5, 10, 15, 30].map((n) => <option key={n} value={n}>{n}s</option>)}</select>
      </Row>
      <Row title={isAr ? "صوت الفيديو مستقل عن الموسيقى" : "Video volume is independent"} desc={isAr ? "يتحكم صوت الفيديو في الفيديو فقط (مفعّل دائماً)" : "Always on"}><span className="text-xs text-emerald-300">✓</span></Row>
      <Row title={isAr ? "السماح بإعادة تشغيل الموسيقى مع الفيديو" : "Allow music alongside video"} desc={isAr ? "عند بدء فيديو تتوقف الموسيقى وتحفظ موضعها؛ يمكنك تشغيلها يدوياً" : "Music pauses when a video starts"}><Toggle on={p.autoResumeVideoMusic} onChange={(v) => p.set({ autoResumeVideoMusic: v })} label="mix" /></Row>
      <Row title={isAr ? "التشغيل في الخلفية" : "Background playback"} desc={isAr ? "يستمر الصوت مع شاشة القفل عبر Media Session حيث يسمح المتصفح/النظام" : "Continues with lock-screen controls where the browser/OS allows"}><span className="text-xs text-emerald-300">Media Session ✓</span></Row>
    </div>
  );
}

function AiSettings({ isAr }: { isAr: boolean }) {
  const p = usePrefs();
  const { setAiThinking, clearAiChat } = useMediaStore();
  return (
    <div className="space-y-2">
      <Row title="Thinking" desc={isAr ? "تحليل أعمق وتحقق من كل نتيجة وعرض المراحل" : "Deeper analysis with verification & visible stages"}>
        <Toggle on={p.aiThinking} onChange={(v) => { p.set({ aiThinking: v }); setAiThinking(v); }} label="thinking" />
      </Row>
      <Row title={isAr ? "نبرة الرد" : "Reply tone"}>
        <select value={p.aiTone} onChange={(e) => p.set({ aiTone: e.target.value as typeof p.aiTone })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white">
          <option value="auto">{isAr ? "تلقائي (حسب أسلوبك)" : "Auto"}</option><option value="egyptian">مصري</option><option value="msa">فصحى</option><option value="english">English</option>
        </select>
      </Row>
      <Row title={isAr ? "محلي بالكامل" : "Fully local"} desc={isAr ? "الفهم والتنفيذ يعملان على جهازك بدون إنترنت أو إرسال بياناتك" : "Understanding and execution run on-device"}><span className="text-xs text-emerald-300">✓</span></Row>
      <Row title={isAr ? "مسح سجل المحادثة" : "Clear chat history"}><Btn danger onClick={() => void clearAiChat().then(() => toast.success(isAr ? "تم المسح" : "Cleared"))}>{isAr ? "مسح" : "Clear"}</Btn></Row>
    </div>
  );
}

function StorageSection({ isAr }: { isAr: boolean }) {
  const { media, linkedDirectories, loadLibrary, linkDeviceFolder } = useMediaStore();
  const [est, setEst] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const [stores, setStores] = useState<tools.StoreInfo[]>([]);
  const [missing, setMissing] = useState<tools.MissingFile[] | null>(null);
  const [, bump] = useState(0);
  const load = useCallback(async () => {
    setEst(await tools.storageEstimate());
    setStores(await tools.inspectIndexedDb());
    await refreshHandleStates();
    bump((x) => x + 1);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const byCat = useMemo(() => {
    const m: Record<string, { n: number; b: number }> = {};
    for (const f of media) { m[f.category] = { n: (m[f.category]?.n ?? 0) + 1, b: (m[f.category]?.b ?? 0) + f.sizeBytes }; }
    return m;
  }, [media]);
  const byMode = useMemo(() => {
    const m: Record<string, number> = {};
    for (const f of media) m[f.storageMode] = (m[f.storageMode] ?? 0) + 1;
    return m;
  }, [media]);
  const pct = est && est.quota > 0 ? Math.min(100, (est.usage / est.quota) * 100) : 0;
  const modeNames: Record<string, string> = { vault: "IndexedDB (مستورد)", opfs: "OPFS (مستورد)", "local-handle": "مرتبط مباشرة بالجهاز", stream: "روابط" };

  return (
    <div className="space-y-5">
      <Group title={isAr ? "المساحة" : "Space"}>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <div className="mb-1 flex justify-between text-xs text-white/70"><span>{formatBytes(est?.usage ?? 0)} {isAr ? "مستخدمة" : "used"}</span><span>{formatBytes(est?.quota ?? 0)} {isAr ? "متاحة" : "quota"}</span></div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/10" dir="ltr"><div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400" style={{ width: `${pct}%` }} /></div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-5">
            {Object.entries(byCat).map(([k, v]) => <div key={k} className="rounded-xl bg-black/30 px-2.5 py-2"><p className="text-white/45">{({ audio: "صوت", video: "فيديو", image: "صور", document: "مستندات", other: "أخرى" } as Record<string, string>)[k] ?? k}</p><p className="font-bold text-white">{v.n} · {formatBytes(v.b)}</p></div>)}
          </div>
        </div>
        <Row title={isAr ? "التخزين الدائم" : "Persistent storage"} desc={est?.persisted ? (isAr ? "مفعّل: لن يمسح المتصفح بياناتك عند ضيق المساحة" : "Granted") : isAr ? "غير مفعّل: قد يمسح المتصفح البيانات عند ضيق المساحة" : "Not granted"}>
          {est?.persisted ? <span className="text-xs text-emerald-300">✓</span> : <Btn onClick={async () => { const ok = await navigator.storage?.persist?.(); toast[ok ? "success" : "info"](ok ? (isAr ? "تم تفعيل التخزين الدائم" : "Granted") : isAr ? "رفض المتصفح الطلب" : "Browser declined"); void load(); }}>{isAr ? "طلب" : "Request"}</Btn>}
        </Row>
        <Row title={isAr ? "الدعم في هذا المتصفح" : "Support in this browser"} desc="">
          <div className="flex flex-wrap justify-end gap-1.5 text-[10.5px]">
            {[["OPFS", !!navigator.storage?.getDirectory], ["File System Access", "showDirectoryPicker" in window], ["IndexedDB", true], ["Service Worker", "serviceWorker" in navigator], ["Storage API", !!navigator.storage?.estimate]].map(([n, ok]) => <span key={String(n)} className={`rounded-full px-2 py-0.5 ${ok ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}>{String(n)} {ok ? "✓" : "✗"}</span>)}
          </div>
        </Row>
      </Group>

      <Group title={isAr ? "أين الملفات؟" : "Where files live"}>
        <div className="flex flex-wrap gap-2">{Object.entries(byMode).map(([k, n]) => <span key={k} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/80">{modeNames[k] ?? k}: <b>{n}</b></span>)}{!media.length && <span className="text-xs text-white/40">{isAr ? "لا ملفات بعد" : "No files yet"}</span>}</div>
      </Group>

      <Group title={isAr ? "المصادر المرتبطة بالجهاز وصلاحياتها" : "Linked sources & permissions"}>
        {linkedDirectories.length === 0 && <p className="px-1 text-xs text-white/40">{isAr ? "لا توجد مجلدات مرتبطة. استخدم «ربط مجلد» عند الاستيراد." : "No linked folders yet."}</p>}
        {linkedDirectories.map((d) => {
          const st = getHandleState(d.id);
          const color = st === "granted" ? "text-emerald-300 bg-emerald-500/15" : st === "prompt" ? "text-amber-300 bg-amber-500/15" : "text-red-300 bg-red-500/15";
          return (
            <Row key={d.id} title={d.name} desc={`${d.fileCount} ${isAr ? "ملف" : "files"} · ${d.permissionMode}`}>
              <div className="flex items-center gap-1.5">
                <span className={`rounded-full px-2 py-0.5 text-[10px] ${color}`}>{({ granted: isAr ? "ممنوحة" : "granted", prompt: isAr ? "تحتاج تجديد" : "needs renewal", denied: isAr ? "مسحوبة" : "revoked", missing: isAr ? "المصدر مفقود" : "missing", unknown: "?" } as Record<string, string>)[st]}</span>
                <Btn onClick={async () => { const ok = await requestHandlePermission(d.id, "readwrite"); await loadLibrary(true); toast[ok ? "success" : "error"](ok ? (isAr ? "تم التجديد" : "Renewed") : isAr ? "لم تُمنح" : "Not granted"); void load(); }}>{isAr ? "تجديد" : "Renew"}</Btn>
                <Btn danger onClick={async () => { await fetch(`/api/folders/${encodeURIComponent(d.folderId ?? "")}`, { method: "DELETE" }); await removeStoredHandle(d.id); await loadLibrary(true); void load(); }}><Trash2 className="h-3 w-3" /></Btn>
              </div>
            </Row>
          );
        })}
        <Btn onClick={() => void linkDeviceFolder().then(load)}>{isAr ? "ربط مجلد جديد" : "Link new folder"}</Btn>
      </Group>

      <Group title={isAr ? "الملفات المفقودة وإعادة الربط" : "Missing files & relink"}>
        <Btn onClick={async () => setMissing(await tools.scanMissing(media))}><Search className="h-3.5 w-3.5" />{isAr ? "فحص الآن" : "Scan now"}</Btn>
        {missing && missing.length === 0 && <p className="px-1 text-xs text-emerald-300">{isAr ? "✓ كل المراجع سليمة" : "✓ All references are healthy"}</p>}
        {missing?.map((m) => (
          <Row key={m.item.id} title={m.item.title} desc={{ opfs: "ملف OPFS غير موجود", idb: "بيانات IndexedDB غير موجودة", permission: "الصلاحية تحتاج تجديداً", source: "المصدر مفقود أو الصلاحية مسحوبة" }[m.reason]}>
            <div className="flex gap-1.5">
              {(m.reason === "permission" || m.reason === "source") && m.item.linkedDirId && <Btn onClick={async () => { await requestHandlePermission(m.item.linkedDirId!); await loadLibrary(true); setMissing(await tools.scanMissing(useMediaStore.getState().media)); }}>{isAr ? "تجديد" : "Renew"}</Btn>}
              {m.reason === "opfs" && <Btn onClick={async () => { const found = (await tools.listOpfs()).find((f) => f.sizeBytes === m.item.sizeBytes && (f.name.includes(m.item.id) || f.name.endsWith(m.item.originalName.replace(/[^a-zA-Z0-9._-]/g, "_")))); if (found) { await fetch(`/api/media/${m.item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ opfsPath: found.path }) }); await loadLibrary(true); setMissing(await tools.scanMissing(useMediaStore.getState().media)); toast.success(isAr ? "أُعيد الربط" : "Relinked"); } else toast.error(isAr ? "لم أجد الملف داخل OPFS" : "Not found in OPFS"); }}>{isAr ? "إعادة ربط" : "Relink"}</Btn>}
              <Btn danger onClick={async () => { await useMediaStore.getState().deleteMedia(m.item.id, true); setMissing((x) => x?.filter((y) => y.item.id !== m.item.id) ?? null); }}>{isAr ? "إزالة المرجع" : "Remove ref"}</Btn>
            </div>
          </Row>
        ))}
      </Group>

      <Group title={isAr ? "قاعدة البيانات المحلية" : "Local database"}>
        <div className="overflow-hidden rounded-2xl border border-white/8">
          {stores.map((s) => <div key={s.name} className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-2 text-xs last:border-0"><span className="text-white/80">{s.label}</span><span className="tabular-nums text-white/50">{s.count} · {s.bytes === null ? "—" : formatBytes(s.bytes)}</span></div>)}
        </div>
      </Group>

      <Group title={isAr ? "النسخ الاحتياطي والاستعادة" : "Backup & restore"}>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={async () => { tools.downloadBlob(await tools.exportBackup(), `USE-PLAYER-backup-${new Date().toISOString().slice(0, 10)}.json`); }}><Download className="h-3.5 w-3.5" />{isAr ? "تصدير نسخة (مكتبة + إعدادات)" : "Export backup"}</Btn>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"><Upload className="h-3.5 w-3.5" />{isAr ? "استعادة نسخة" : "Restore"}
            <input type="file" accept="application/json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const r = await tools.importBackup(f); toast.success(isAr ? `تمت استعادة ${r.restored} سجل` : `Restored ${r.restored}`); await loadLibrary(true); } catch { toast.error(isAr ? "ملف غير صالح" : "Invalid file"); } e.target.value = ""; }} />
          </label>
        </div>
        <p className="px-1 text-[11px] text-white/40">{isAr ? "النسخة تحفظ بيانات المكتبة والقوائم والإعدادات (وليس محتوى الملفات الضخمة)." : "Backups hold library data and settings, not the bulky file contents."}</p>
      </Group>
    </div>
  );
}

function OfflineSection({ isAr }: { isAr: boolean }) {
  const off = useOfflineReadiness();
  const [caches, setCaches] = useState<Array<{ name: string; entries: string[] }>>([]);
  const [sw, setSw] = useState<string[]>([]);
  const refresh = useCallback(async () => { setCaches(await tools.listCaches()); setSw(await tools.listServiceWorkers()); }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return (
    <div className="space-y-2">
      <Row title={isAr ? "حالة الجاهزية" : "Readiness"} desc={off.label}><span className={`rounded-full px-3 py-1 text-xs ${off.ready ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-200"}`}>{off.short}</span></Row>
      <Row title={isAr ? "الاتصال" : "Connection"}><span className="text-xs text-white/70">{off.online ? "Online" : "Offline"}</span></Row>
      <Row title="Service Workers" desc={sw.join(" · ") || (isAr ? "لا يوجد (نسخة الملف المحلي لا تحتاجه)" : "None (not needed for the local file)")}>
        {sw.length > 0 && <Btn danger onClick={async () => { await tools.unregisterServiceWorkers(); void refresh(); }}>{isAr ? "إلغاء التسجيل" : "Unregister"}</Btn>}
      </Row>
      {caches.map((c) => <Row key={c.name} title={c.name} desc={`${c.entries.length} ${isAr ? "مورد محفوظ" : "entries"}`}><Btn danger onClick={async () => { await tools.deleteCache(c.name); void refresh(); }}>{isAr ? "حذف الكاش" : "Delete cache"}</Btn></Row>)}
    </div>
  );
}

function AccessSection({ isAr }: { isAr: boolean }) {
  const p = usePrefs();
  return (
    <div className="space-y-2">
      <Row title={isAr ? "الحركة والأنيميشن" : "Animations"}>
        <select value={p.animations} onChange={(e) => p.set({ animations: e.target.value as typeof p.animations })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white"><option value="full">{isAr ? "كاملة" : "Full"}</option><option value="reduced">{isAr ? "مخففة" : "Reduced"}</option><option value="off">{isAr ? "بدون" : "Off"}</option></select>
      </Row>
      <Row title={isAr ? "حجم الخط" : "Font size"}><input type="range" min={0.85} max={1.35} step={0.05} value={p.fontScale} onChange={(e) => p.set({ fontScale: +e.target.value })} className="w-32 accent-sky-400" /></Row>
      <Row title={isAr ? "تباين عالٍ" : "High contrast"}><Toggle on={p.highContrast} onChange={(v) => p.set({ highContrast: v })} label="contrast" /></Row>
      <Row title={isAr ? "الكثافة" : "Density"}><select value={p.density} onChange={(e) => p.set({ density: e.target.value as typeof p.density })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white"><option value="comfortable">{isAr ? "مريحة" : "Comfortable"}</option><option value="compact">{isAr ? "مدمجة" : "Compact"}</option></select></Row>
      <Row title={isAr ? "اتباع تفضيل النظام «تقليل الحركة»" : "Follow system reduced motion"}><Toggle on={p.reduceMotionAuto} onChange={(v) => p.set({ reduceMotionAuto: v })} label="rm" /></Row>
      <Row title={isAr ? "الأداء" : "Performance"} desc={isAr ? "تحميل تدريجي للصفحات والمعاينات، تحرير الذاكرة تلقائياً، وعناوين Blob محدودة (24)" : "Lazy pages/previews, auto memory release, capped Blob URLs"}><span className="text-xs text-emerald-300">✓</span></Row>
    </div>
  );
}

function DiagSection({ isAr }: { isAr: boolean }) {
  const [rows, setRows] = useState<DiagnosticRecord[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => setRows(await listDiagnostics()), []);
  useEffect(() => { void load(); }, [load]);
  return (
    <div className="space-y-2">
      {rows.length === 0 && <p className="rounded-2xl border border-white/8 p-6 text-center text-sm text-white/45">{isAr ? "لا أخطاء مسجلة 🎉" : "No errors recorded 🎉"}</p>}
      {rows.map((d) => (
        <div key={d.id} className="rounded-2xl border border-white/8 bg-white/[0.03] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-red-500/15 px-2 py-1 font-mono text-sm font-bold text-red-300">{d.code}</span>
            <span className="font-mono text-[10px] text-white/40">{d.id}</span>
            <span className="text-xs text-white/70">{OP_LABELS_AR[d.op]} · {d.stage}</span>
            <span className="ms-auto text-[10px] text-white/40">{new Date(d.at).toLocaleString()}</span>
          </div>
          <p className="mt-1 text-xs text-white/65">{d.reasonText} <i className="text-white/35">({d.certainty})</i></p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Btn onClick={() => { void navigator.clipboard?.writeText(d.code); toast.success(isAr ? "تم النسخ" : "Copied", { duration: 1000 }); }}>{isAr ? "نسخ الرقم" : "Copy"}</Btn>
            <Btn onClick={() => setOpen(open === d.id ? null : d.id)}>{isAr ? "التفاصيل" : "Details"}</Btn>
            <Btn onClick={() => explainErrorWithAi(d)}><Sparkles className="h-3.5 w-3.5" />{isAr ? "اشرح الخطأ" : "Explain"}</Btn>
          </div>
          {open === d.id && <pre className="mt-2 max-h-52 overflow-auto rounded-xl bg-black/40 p-3 text-[10.5px] text-white/70" dir="ltr">{JSON.stringify({ exception: `${d.exceptionName}: ${d.exceptionMessage}`, appVersion: d.appVersion, env: d.env, context: d.context }, null, 2)}</pre>}
        </div>
      ))}
    </div>
  );
}

function Browser({ title, icon, items, onDelete, empty }: { title: string; icon: React.ReactNode; items: Array<{ id: string; label: string; size?: string }>; onDelete: (id: string) => Promise<void>; empty: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-4 py-3 text-start text-sm font-semibold text-white">{icon}{title}<span className="ms-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{items.length}</span></button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
            <ul className="max-h-64 overflow-auto border-t border-white/8 px-2 py-2 text-[11px]">
              {items.length === 0 && <li className="p-3 text-white/40">{empty}</li>}
              {items.slice(0, 300).map((it) => (
                <li key={it.id} className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-white/5"><span className="min-w-0 flex-1 truncate font-mono text-white/75" dir="ltr">{it.label}</span><span className="shrink-0 text-white/40">{it.size}</span><button type="button" onClick={() => void onDelete(it.id)} className="shrink-0 text-red-300 hover:text-red-200" aria-label="delete"><Trash2 className="h-3.5 w-3.5" /></button></li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DangerSection({ isAr }: { isAr: boolean }) {
  const { loadLibrary } = useMediaStore();
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<{ idb: tools.StoreInfo[]; opfs: Awaited<ReturnType<typeof tools.listOpfs>>; ls: ReturnType<typeof tools.listLocalStorage>; ck: ReturnType<typeof tools.listCookies>; caches: Awaited<ReturnType<typeof tools.listCaches>>; others: string[]; keys: Record<string, string[]> }>({ idb: [], opfs: [], ls: [], ck: [], caches: [], others: [], keys: {} });
  const [confirmText, setConfirmText] = useState("");
  const [openStore, setOpenStore] = useState<StoreName | null>(null);
  useEffect(() => {
    (async () => {
      const idb = await tools.inspectIndexedDb();
      const keys: Record<string, string[]> = {};
      if (openStore) keys[openStore] = await tools.listStoreKeys(openStore);
      setData({ idb, opfs: await tools.listOpfs(), ls: tools.listLocalStorage(), ck: tools.listCookies(), caches: await tools.listCaches(), others: await tools.listOtherDatabases(), keys });
    })();
  }, [tick, openStore]);
  const re = () => { setTick((x) => x + 1); void loadLibrary(true); };
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-xs leading-relaxed text-red-100">
        <b>{isAr ? "تنبيه:" : "Warning:"}</b> {isAr ? "هذه الصفحة تعرض كل ما يخزّنه التطبيق في المتصفح وتتيح حذفه. الحذف هنا نهائي وقد يترك مراجع ملفات بلا بيانات (يمكن تنظيفها من «فحص الملفات المفقودة»)." : "This page lists everything the app stores in this browser and lets you delete it. Deletion is permanent and may leave file references without data."}
      </div>

      <Group title="IndexedDB">
        {data.idb.map((s) => (
          <div key={s.name} className="rounded-2xl border border-white/10 bg-white/[0.03]">
            <div className="flex items-center gap-2 px-4 py-2.5">
              <button type="button" onClick={() => setOpenStore(openStore === s.name ? null : s.name)} className="min-w-0 flex-1 text-start"><p className="text-xs font-semibold text-white">{s.label} <span className="font-mono text-[10px] text-white/35">{DB_LABEL(s.name)}</span></p><p className="text-[10px] text-white/45">{s.count} · {s.bytes === null ? "—" : formatBytes(s.bytes)}</p></button>
              <Btn danger disabled={s.count === 0} onClick={async () => { if (!confirm(isAr ? `مسح «${s.label}» بالكامل؟` : "Clear this store?")) return; await tools.clearStore(s.name); if (s.name === STORES.blobs) toast.info(isAr ? "حُذفت بيانات الملفات؛ ستظهر كمفقودة" : "File data removed"); re(); }}>{isAr ? "مسح" : "Clear"}</Btn>
            </div>
            {openStore === s.name && (
              <ul className="max-h-44 overflow-auto border-t border-white/8 px-3 py-2 text-[10.5px]">
                {(data.keys[s.name] ?? []).map((k) => <li key={k} className="flex items-center gap-2 py-0.5"><span className="min-w-0 flex-1 truncate font-mono text-white/70" dir="ltr">{k}</span><button type="button" className="text-red-300" onClick={async () => { await tools.deleteStoreKey(s.name, k); re(); }}><Trash2 className="h-3 w-3" /></button></li>)}
              </ul>
            )}
          </div>
        ))}
        {data.others.map((n) => <Row key={n} title={`DB: ${n}`}><Btn danger onClick={async () => { await tools.deleteDatabase(n); re(); }}>{isAr ? "حذف" : "Delete"}</Btn></Row>)}
      </Group>

      <Group title="OPFS · localStorage · Cookies · Cache Storage">
        <Browser title="OPFS" icon={<HardDrive className="h-4 w-4 text-emerald-400" />} empty={isAr ? "لا ملفات" : "Empty"} items={data.opfs.map((f) => ({ id: f.path, label: f.path, size: formatBytes(f.sizeBytes) }))} onDelete={async (p) => { await tools.deleteOpfsPath(p); re(); }} />
        <Browser title="localStorage" icon={<FileText className="h-4 w-4 text-amber-400" />} empty={isAr ? "فارغ" : "Empty"} items={data.ls.map((k) => ({ id: k.key, label: k.key, size: formatBytes(k.bytes) }))} onDelete={async (k) => { localStorage.removeItem(k); re(); }} />
        <Browser title="Cookies" icon={<Layers className="h-4 w-4 text-pink-400" />} empty={isAr ? "لا كوكيز (التطبيق لا يستخدمها)" : "None (the app doesn't use cookies)"} items={data.ck.map((c) => ({ id: c.name, label: c.name, size: formatBytes(c.bytes) }))} onDelete={async (n) => { tools.deleteCookie(n); re(); }} />
        <Browser title="Cache Storage" icon={<Cloud className="h-4 w-4 text-sky-400" />} empty={isAr ? "فارغ" : "Empty"} items={data.caches.flatMap((c) => c.entries.map((e) => ({ id: `${c.name}|${e}`, label: `${c.name} › ${e.replace(location.origin, "")}` })))} onDelete={async (id) => { const [n, u] = id.split("|"); await tools.deleteCache(n, u); re(); }} />
      </Group>

      <Group title={isAr ? "حذف كل شيء" : "Wipe everything"}>
        <div className="rounded-2xl border border-red-400/30 bg-red-500/5 p-4">
          <p className="mb-2 text-xs text-white/70">{isAr ? "يحذف المكتبة والملفات المستوردة والإعدادات والكاش. اكتب «حذف» للتأكيد." : "Deletes library, imported files, settings and caches. Type DELETE to confirm."}</p>
          <div className="flex gap-2"><input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-white outline-none" /><Btn danger disabled={!["حذف", "DELETE"].includes(confirmText.trim())} onClick={async () => { await tools.wipeEverything(); location.reload(); }}>{isAr ? "حذف الكل" : "Wipe"}</Btn></div>
        </div>
      </Group>
    </div>
  );
}
const DB_LABEL = (n: string) => n;

function AppData({ isAr }: { isAr: boolean }) {
  const { media, playlists, folders, bookmarks, history, linkedDirectories } = useMediaStore();
  const [href, setHref] = useState("");
  useEffect(() => setHref(location.href.split("#")[0]), []);
  const cnt = (c: string) => media.filter((m) => !m.isTrashed && m.category === c).length;
  const ext = useMemo(() => { const m: Record<string, number> = {}; media.filter((x) => !x.isTrashed).forEach((x) => { m[x.extension || "?"] = (m[x.extension || "?"] ?? 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 14); }, [media]);
  const info: Array<[string, string]> = [
    [isAr ? "رابط التطبيق الحالي" : "Current app link", href],
    [isAr ? "نوع التشغيل" : "Run mode", location.protocol === "file:" ? (isAr ? "ملف HTML محلي مستقل" : "Standalone local HTML") : isAr ? "موقع مستضاف (PWA)" : "Hosted (PWA)"],
    [isAr ? "الإصدار" : "Version", APP_VERSION],
    [isAr ? "المطور" : "Developer", "Joseph MR"],
    [isAr ? "المتصفح" : "Browser", navigator.userAgent],
  ];
  const stats: Array<[string, number]> = [[isAr ? "إجمالي الملفات" : "Total files", media.filter((m) => !m.isTrashed).length], [isAr ? "صوتيات" : "Audio", cnt("audio")], [isAr ? "فيديو" : "Video", cnt("video")], [isAr ? "صور" : "Images", cnt("image")], [isAr ? "مستندات" : "Documents", cnt("document")], [isAr ? "في المحذوفات" : "In trash", media.filter((m) => m.isTrashed).length], [isAr ? "قوائم التشغيل" : "Playlists", playlists.filter((p) => !p.isSmart).length], [isAr ? "المجلدات" : "Folders", folders.length], [isAr ? "علامات مرجعية" : "Bookmarks", bookmarks.length], [isAr ? "سجل التشغيل" : "History", history.length], [isAr ? "مصادر مرتبطة" : "Linked sources", linkedDirectories.length]];
  return (
    <div className="space-y-5">
      <Group title={isAr ? "معلومات" : "Info"}>{info.map(([k, v]) => <Row key={k} title={k}><span className="block max-w-[60vw] truncate text-xs text-white/70 sm:max-w-md" dir="ltr" title={v}>{v}</span></Row>)}</Group>
      <Group title={isAr ? "الأعداد" : "Counts"}><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{stats.map(([k, v]) => <div key={k} className="rounded-2xl border border-white/8 bg-white/[0.03] p-3"><p className="text-[11px] text-white/45">{k}</p><p className="text-xl font-black tabular-nums text-white">{v}</p></div>)}</div></Group>
      <Group title={isAr ? "أنواع الملفات (الامتدادات)" : "File types"}><div className="flex flex-wrap gap-2">{ext.map(([k, v]) => <span key={k} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/80">.{k} · <b>{v}</b></span>)}</div></Group>
    </div>
  );
}

const TECH: Array<{ name: string; dep: string; role: string; url: string; license: string }> = [
  { name: "Next.js", dep: "next", role: "إطار التطبيق وبيئة التطوير/الفحص", url: "https://nextjs.org", license: "MIT" },
  { name: "React", dep: "react", role: "بناء الواجهة", url: "https://react.dev", license: "MIT" },
  { name: "Vite", dep: "vite", role: "تجميع النسخة المستقلة USE PLAYER.html", url: "https://vite.dev", license: "MIT" },
  { name: "vite-plugin-singlefile", dep: "vite-plugin-singlefile", role: "تضمين كل الموارد في ملف HTML واحد", url: "https://github.com/richardtallent/vite-plugin-singlefile", license: "MIT" },
  { name: "Tailwind CSS", dep: "tailwindcss", role: "التنسيق والثيمات", url: "https://tailwindcss.com", license: "MIT" },
  { name: "Framer Motion", dep: "framer-motion", role: "الأنيميشن والانتقالات", url: "https://motion.dev", license: "MIT" },
  { name: "Zustand", dep: "zustand", role: "إدارة حالة التطبيق", url: "https://zustand.docs.pmnd.rs", license: "MIT" },
  { name: "PDF.js", dep: "pdfjs-dist", role: "عرض PDF بطبقة نص حقيقية", url: "https://mozilla.github.io/pdf.js/", license: "Apache-2.0" },
  { name: "music-metadata", dep: "music-metadata", role: "قراءة وسوم وأغلفة الصوت محلياً", url: "https://github.com/Borewit/music-metadata", license: "MIT" },
  { name: "hls.js", dep: "hls.js", role: "تشغيل بث HLS", url: "https://github.com/video-dev/hls.js", license: "Apache-2.0" },
  { name: "WaveSurfer.js", dep: "wavesurfer.js", role: "موجات الصوت وقص المقاطع", url: "https://wavesurfer.xyz", license: "BSD-3-Clause" },
  { name: "Mammoth", dep: "mammoth", role: "عرض مستندات Word", url: "https://github.com/mwilliamson/mammoth.js", license: "BSD-2-Clause" },
  { name: "SheetJS (xlsx)", dep: "xlsx", role: "جداول Excel", url: "https://sheetjs.com", license: "Apache-2.0" },
  { name: "marked", dep: "marked", role: "عرض Markdown", url: "https://marked.js.org", license: "MIT" },
  { name: "highlight.js", dep: "highlight.js", role: "تلوين الأكواد", url: "https://highlightjs.org", license: "BSD-3-Clause" },
  { name: "DOMPurify", dep: "dompurify", role: "تعقيم HTML المعروض", url: "https://github.com/cure53/DOMPurify", license: "Apache-2.0/MPL-2.0" },
  { name: "Fuse.js", dep: "fuse.js", role: "بحث تقريبي في الواجهة", url: "https://www.fusejs.io", license: "Apache-2.0" },
  { name: "cmdk", dep: "cmdk", role: "لوحة الأوامر Ctrl+K", url: "https://cmdk.paco.me", license: "MIT" },
  { name: "Radix UI", dep: "@radix-ui/react-dialog", role: "مكونات واجهة متاحة", url: "https://www.radix-ui.com", license: "MIT" },
  { name: "Sonner", dep: "sonner", role: "الإشعارات", url: "https://sonner.emilkowal.ski", license: "MIT" },
  { name: "Lucide", dep: "lucide-react", role: "الأيقونات", url: "https://lucide.dev", license: "ISC" },
  { name: "exifr", dep: "exifr", role: "بيانات EXIF للصور", url: "https://github.com/MikeKovarik/exifr", license: "MIT" },
  { name: "fast-average-color", dep: "fast-average-color", role: "استخراج لون الغلاف", url: "https://github.com/fast-average-color/fast-average-color", license: "MIT" },
  { name: "canvas-confetti", dep: "canvas-confetti", role: "تأثيرات احتفالية", url: "https://github.com/catdad/canvas-confetti", license: "ISC" },
  { name: "IBM Plex Sans Arabic / Plus Jakarta / JetBrains Mono", dep: "@fontsource/ibm-plex-sans-arabic", role: "الخطوط (مضمّنة محلياً)", url: "https://fontsource.org", license: "OFL-1.1" },
  { name: "File System Access API · OPFS · IndexedDB · Service Worker · Media Session", dep: "", role: "تقنيات المتصفح للتخزين والعمل دون إنترنت والتشغيل في الخلفية", url: "https://developer.mozilla.org", license: "—" },
];

function TechSection({ isAr }: { isAr: boolean }) {
  const deps = { ...(pkg as { dependencies: Record<string, string> }).dependencies } as Record<string, string>;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {TECH.map((t) => (
        <a key={t.name} href={t.url} target="_blank" rel="noreferrer" className="rounded-2xl border border-white/8 bg-white/[0.03] p-3 transition-colors hover:bg-white/[0.07]">
          <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-white">{t.name}</p><span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white/70">{t.dep ? (deps[t.dep] ?? (pkg as { devDependencies?: Record<string, string> }).devDependencies?.[t.dep] ?? "") : "Web"}</span></div>
          <p className="mt-0.5 text-[11.5px] text-white/55">{t.role}</p>
          <p className="mt-1 text-[10px] text-white/35">{isAr ? "الترخيص" : "License"}: {t.license}</p>
        </a>
      ))}
    </div>
  );
}

function AboutSection() {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <motion.div initial={{ scale: 0.6, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 14 }} className="flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-sky-400 via-indigo-500 to-fuchsia-500 shadow-2xl"><Music2 className="h-12 w-12 text-white" /></motion.div>
      <h2 className="text-3xl font-black tracking-wide text-white">USE PLAYER</h2>
      <p className="text-sm text-white/70">Developed by <b className="text-white">Joseph MR</b></p>
      <p className="font-mono text-xs text-white/45">v{APP_VERSION}</p>
      <p className="max-w-md text-xs leading-relaxed text-white/50">مشغل موسيقى وفيديو وصور ومستندات يعمل بالكامل على جهازك: تخزين محلي، وصول مباشر لملفات الجهاز، مساعد ذكي محلي، وعمل دون إنترنت.</p>
    </div>
  );
}

/* ───────── Shell ───────── */

export function SettingsCenter() {
  const { settingsOpen, setSettingsOpen, settingsSection, playback } = useMediaStore();
  const isAr = playback.language === "ar";
  const [section, setSection] = useState<SectionId>("general");
  const [q, setQ] = useState("");
  useEffect(() => { if (settingsOpen && SECTIONS.some((s) => s.id === settingsSection)) setSection(settingsSection as SectionId); }, [settingsOpen, settingsSection]);
  useEffect(() => {
    if (!settingsOpen) return;
    const on = (e: KeyboardEvent) => e.key === "Escape" && setSettingsOpen(false);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [settingsOpen, setSettingsOpen]);

  const hits = q.trim() ? SECTIONS.filter((s) => `${s.ar} ${s.en} ${s.keywords}`.toLowerCase().includes(q.trim().toLowerCase())) : SECTIONS;
  const cur = SECTIONS.find((s) => s.id === section)!;

  const body = (() => {
    switch (section) {
      case "general": return <General isAr={isAr} />;
      case "appearance": return <Appearance isAr={isAr} />;
      case "playback": return <Playback isAr={isAr} />;
      case "ai": return <AiSettings isAr={isAr} />;
      case "storage": return <StorageSection isAr={isAr} />;
      case "offline": return <OfflineSection isAr={isAr} />;
      case "accessibility": return <AccessSection isAr={isAr} />;
      case "diagnostics": return <DiagSection isAr={isAr} />;
      case "danger": return <DangerSection isAr={isAr} />;
      case "appdata": return <AppData isAr={isAr} />;
      case "tech": return <TechSection isAr={isAr} />;
      case "about": return <AboutSection />;
    }
  })();

  return (
    <AnimatePresence>
      {settingsOpen && (
        <motion.div key="settings" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[130] flex items-stretch justify-center bg-black/70 p-0 backdrop-blur-md sm:items-center sm:p-4" onClick={() => setSettingsOpen(false)} role="dialog" aria-modal="true" aria-label="Settings">
          <motion.div
            initial={{ scale: 0.96, y: 24, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.96, y: 24, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}
            onClick={(e) => e.stopPropagation()} dir={isAr ? "rtl" : "ltr"}
            className="settings-panel flex h-full w-full max-w-6xl flex-col overflow-hidden border-white/15 bg-[#151518] shadow-2xl sm:h-[min(92dvh,860px)] sm:rounded-3xl sm:border md:flex-row"
          >
            <aside className="flex shrink-0 flex-col border-b border-white/8 bg-[#111113] md:w-64 md:border-b-0 md:border-e">
              <div className="flex items-center gap-2 px-4 py-3">
                <Wrench className="h-4 w-4 text-sky-400" /><h2 className="text-sm font-black text-white">{isAr ? "الإعدادات" : "Settings"}</h2>
                <button type="button" onClick={() => setSettingsOpen(false)} className="ms-auto rounded-full p-1.5 text-white/60 hover:bg-white/10 md:hidden" aria-label="close"><X className="h-4 w-4" /></button>
              </div>
              <div className="px-3 pb-2"><div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3"><Search className="h-3.5 w-3.5 text-white/40" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={isAr ? "ابحث في الإعدادات…" : "Search settings…"} className="h-8 w-full bg-transparent text-xs text-white outline-none" /></div></div>
              <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-visible" aria-label="Settings sections">
                {hits.map((s) => {
                  const Icon = s.icon;
                  const act = s.id === section;
                  return (
                    <button key={s.id} type="button" onClick={() => { setSection(s.id); setQ(""); }} className={`relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${act ? "text-white" : "text-white/60 hover:bg-white/5 hover:text-white"} ${s.id === "danger" ? "text-red-300" : ""}`}>
                      {act && <motion.span layoutId="settings-pill" className="absolute inset-0 rounded-xl bg-white/10" />}
                      <Icon className="relative z-10 h-4 w-4" /><span className="relative z-10 whitespace-nowrap">{isAr ? s.ar : s.en}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="hidden items-center justify-between border-b border-white/8 px-6 py-3 md:flex"><h3 className="flex items-center gap-2 text-base font-bold text-white"><cur.icon className="h-4 w-4 text-sky-400" />{isAr ? cur.ar : cur.en}</h3><button type="button" onClick={() => setSettingsOpen(false)} className="rounded-full p-1.5 text-white/60 hover:bg-white/10" aria-label="close"><X className="h-4 w-4" /></button></div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                <AnimatePresence mode="wait"><motion.div key={section} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>{body}</motion.div></AnimatePresence>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

void Film; void Languages; void idbClear;
