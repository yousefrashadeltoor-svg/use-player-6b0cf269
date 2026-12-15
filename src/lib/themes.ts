/** USE PLAYER — تعريفات الثيمات الهيكلية ومجموعات الألوان والقوالب. */

export interface ThemeDef {
  id: string;
  ar: string;
  en: string;
  desc: string;
  /** ألوان تُستخدم لرسم معاينة حقيقية مصغرة */
  bg: string;
  surface: string;
  fg: string;
  accent: string;
}

export const THEMES: ThemeDef[] = [
  { id: "obsidian", ar: "أوبسيديان (الأساسي)", en: "Obsidian (Default)", desc: "التصميم الحالي كاملاً: داكن هادئ بحواف ناعمة", bg: "#141414", surface: "#1b1b1e", fg: "#f5f5f5", accent: "#38bdf8" },
  { id: "glass", ar: "زجاجي أورورا", en: "Aurora Glass", desc: "أسطح زجاجية شفافة وتدرجات شفقية", bg: "#0b1020", surface: "rgba(255,255,255,.10)", fg: "#ffffff", accent: "#a78bfa" },
  { id: "brutal", ar: "نيو بروتال", en: "Neo Brutal", desc: "حواف سميكة وظلال صلبة وخطوط ثقيلة", bg: "#fff4d6", surface: "#ffffff", fg: "#111111", accent: "#ff5c35" },
  { id: "terminal", ar: "طرفية ريترو VHS", en: "Retro Terminal", desc: "شاشة فوسفورية خضراء بخط أحادي وخطوط مسح", bg: "#030a05", surface: "#07140b", fg: "#7dff9b", accent: "#39ff14" },
  { id: "royal", ar: "ملكي فاخر", en: "Royal Gold", desc: "أسود عميق وذهب مع خطوط سيريف أنيقة", bg: "#0c0a07", surface: "#17130c", fg: "#f4e7c5", accent: "#d4af37" },
  { id: "paper", ar: "ورقي فاتح", en: "Paper Light", desc: "خلفية فاتحة دافئة بظلال ناعمة جداً", bg: "#f3efe7", surface: "#fffdf8", fg: "#2a2622", accent: "#c2410c" },
  { id: "vinyl", ar: "استوديو الأسطوانات", en: "Vinyl Studio", desc: "خشب داكن وأسطوانة دوارة بإحساس استوديو", bg: "#1a120c", surface: "#2a1d14", fg: "#f1e2cf", accent: "#e8a33d" },
  { id: "cyber", ar: "سايبر HUD", en: "Cyber HUD", desc: "واجهة مستقبلية بحواف مقطوعة وتوهج نيون", bg: "#05060f", surface: "#0b0e22", fg: "#cfe9ff", accent: "#00e5ff" },
  { id: "mono", ar: "مونو بسيط", en: "Minimal Mono", desc: "أبيض وأسود فقط بتفاصيل دقيقة وخطوط رفيعة", bg: "#0a0a0a", surface: "#111111", fg: "#fafafa", accent: "#ffffff" },
  { id: "noir", ar: "نوار سينمائي", en: "Cinema Noir", desc: "شريط سينمائي، حبيبات فيلم ولمسة حمراء", bg: "#0d0d0f", surface: "#16161a", fg: "#ececec", accent: "#e50914" },
];

export interface PaletteDef {
  id: string;
  ar: string;
  en: string;
  /** من الفاتح للغامق: 300 / 400 / 500 / 600 */
  c: [string, string, string, string];
  gradient: string;
}

function pal(id: string, ar: string, en: string, a: string, b: string, c: string, d: string): PaletteDef {
  return { id, ar, en, c: [a, b, c, d], gradient: `linear-gradient(135deg, ${b}, ${d})` };
}

export const PALETTES: PaletteDef[] = [
  pal("sky", "سماوي", "Sky", "#7dd3fc", "#38bdf8", "#0ea5e9", "#0284c7"),
  pal("violet", "بنفسجي", "Violet", "#c4b5fd", "#a78bfa", "#8b5cf6", "#7c3aed"),
  pal("rose", "وردي", "Rose", "#fda4af", "#fb7185", "#f43f5e", "#e11d48"),
  pal("emerald", "زمردي", "Emerald", "#6ee7b7", "#34d399", "#10b981", "#059669"),
  pal("amber", "كهرماني", "Amber", "#fcd34d", "#fbbf24", "#f59e0b", "#d97706"),
  pal("orange", "برتقالي", "Orange", "#fdba74", "#fb923c", "#f97316", "#ea580c"),
  pal("teal", "تركوازي", "Teal", "#5eead4", "#2dd4bf", "#14b8a6", "#0d9488"),
  pal("fuchsia", "فوشيا", "Fuchsia", "#f0abfc", "#e879f9", "#d946ef", "#c026d3"),
  pal("lime", "ليموني", "Lime", "#bef264", "#a3e635", "#84cc16", "#65a30d"),
  pal("crimson", "قرمزي", "Crimson", "#fca5a5", "#f87171", "#ef4444", "#dc2626"),
  pal("indigo", "نيلي", "Indigo", "#a5b4fc", "#818cf8", "#6366f1", "#4f46e5"),
  pal("gold", "ذهبي", "Gold", "#f4e08a", "#e6c85a", "#d4af37", "#b8932a"),
  pal("sunset", "غروب", "Sunset", "#fdba74", "#fb7185", "#e879f9", "#7c3aed"),
  pal("ocean", "محيط", "Ocean", "#67e8f9", "#38bdf8", "#6366f1", "#4338ca"),
  pal("forest", "غابة", "Forest", "#86efac", "#4ade80", "#16a34a", "#166534"),
  pal("candy", "حلوى", "Candy", "#f9a8d4", "#f472b6", "#c084fc", "#818cf8"),
  pal("lava", "حمم", "Lava", "#fde047", "#fb923c", "#ef4444", "#991b1b"),
  pal("mint", "نعناع", "Mint", "#a7f3d0", "#6ee7b7", "#5eead4", "#67e8f9"),
];

export const MUSIC_TEMPLATES = [
  { id: "classic", ar: "كلاسيك USE PLAYER", en: "Classic USE PLAYER", desc: "الصفحة الأصلية للمشغل (قالب «صفحة التشغيل music»)" },
  { id: "haze-soft-light", ar: "Haze — ناعم فاتح", en: "Haze — Soft Light", desc: "قالب Haze الأصلي: سطح ناعم فاتح" },
  { id: "haze-soft-dark", ar: "Haze — ناعم داكن", en: "Haze — Soft Dark", desc: "قالب Haze الأصلي: سطح ناعم داكن" },
  { id: "haze-glass-light", ar: "Haze — زجاجي فاتح", en: "Haze — Glass Light", desc: "قالب Haze الأصلي: زجاج فاتح ملون" },
  { id: "haze-glass-dark", ar: "Haze — زجاجي داكن", en: "Haze — Glass Dark", desc: "قالب Haze الأصلي: زجاج داكن بنفسجي" },
] as const;

export interface VideoSkinDef {
  id: string;
  ar: string;
  pack: "pro" | "cineframe" | "frame" | "vidlux";
  file: string; // مسار داخل public/skins/video
}

export const VIDEO_SKINS: VideoSkinDef[] = [
  { id: "pro", ar: "USE PLAYER Pro (الأساسي)", pack: "pro", file: "" },
  ...["obsidian-cinema:أوبسيديان سينما", "vision-glass:فيجن زجاج", "royal-aurum:رويال أوروم", "studio-pro:ستوديو برو", "island-pill:آيلاند", "pure-minimal:مينيمال نقي", "alabaster-light:ألاباستر فاتح", "neo-brutal:نيو بروتال", "cyber-hud:سايبر HUD", "broadcast-live:بث مباشر", "reels-vertical:ريلز رأسي", "retro-vhs:ريترو VHS"].map((x) => {
    const [id, ar] = x.split(":");
    return { id: `cf-${id}`, ar: `CineFrame — ${ar}`, pack: "cineframe" as const, file: `cineframe/${id}.html` };
  }),
  ...["cinema:سينما", "glass:زجاج", "minimal:مينيمال", "neon:نيون", "classic:كلاسيك", "aurora:أورورا", "editorial:تحريري", "brutal:بروتال", "sunset:غروب", "orbit:مدار"].map((x) => {
    const [id, ar] = x.split(":");
    return { id: `fr-${id}`, ar: `Frame — ${ar}`, pack: "frame" as const, file: `frame/frame-${id}.html` };
  }),
  ...["aurora:أورورا", "cinema:سينما", "emerald:زمرد", "gaming:ألعاب", "glass:زجاج", "minimal:مينيمال", "stream:ستريم", "tube:تيوب"].map((x) => {
    const [id, ar] = x.split(":");
    return { id: `vl-${id}`, ar: `VidLux — ${ar}`, pack: "vidlux" as const, file: `vidlux/vidlux-${id}-player.html` };
  }),
];

export function findTheme(id: string) {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
export function findPalette(id: string) {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}
