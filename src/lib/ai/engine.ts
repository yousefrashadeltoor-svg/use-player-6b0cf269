"use client";

/**
 * USE PLAYER — مساعد محلي بالكامل (بدون إنترنت أو خدمة خارجية).
 * يربط محرك الفهم (nlu.ts) بأدوات تنفيذ حقيقية فوق مخزن التطبيق، مع سياق، ذاكرة، اختيارات تفاعلية،
 * تراجع، تحقق من النتائج، ووضع Thinking يُنفّذ مراحل تحليل/تحقق فعلية.
 */

import { useMediaStore } from "@/store/use-media-store";
import type { AiCard, AiClientAction, AiMessageRecord, MediaFileItem } from "@/lib/types";
import { STORES, idbGetAll, idbPutMany, idbDeleteMany } from "@/lib/local-api/idb";
import { analyze, norm, similarity, tokenize, ORDINALS, type Clause, type Dialect, type IntentName } from "./nlu";
import { findDiagnostic, listDiagnostics, OP_LABELS_AR } from "@/lib/diagnostics";
import { THEMES, PALETTES } from "@/lib/themes";
import { usePrefs } from "@/lib/prefs";
import { formatDuration } from "@/lib/utils";

type Style = Dialect;
type Step = { label: string; status: "run" | "ok" | "warn" | "fail" };
type StepFn = (steps: Step[]) => void;

export interface AiTurn {
  userMessage: AiMessageRecord;
  assistantMessage: AiMessageRecord;
  actions: AiClientAction[];
  matchedFiles: Array<{ id: string; title: string; category: string; artist: string; coverUrl: string | null }>;
  cleared?: boolean;
}

interface Reply {
  text: string;
  cards?: AiCard[];
  choices?: AiMessageRecord["choices"];
  suggestions?: string[];
  undo?: { label: string; token: string } | null;
  diagnosticCode?: string | null;
  files?: MediaFileItem[];
  actions?: AiClientAction[];
  cleared?: boolean;
}

interface Pending {
  kind: "choice" | "cover" | "confirm";
  msgId?: string;
  options?: MediaFileItem[];
  apply?: (item: MediaFileItem) => Promise<Reply>;
  run?: () => Promise<Reply>;
  targetId?: string;
  label?: string;
  created: number;
}

const ctx = {
  lastFileIds: [] as string[],
  lastPlaylistId: null as string | null,
  pending: null as Pending | null,
  undo: [] as Array<{ token: string; label: string; run: () => Promise<void> }>,
  lastIntent: "" as IntentName | "",
  lastQueryItems: [] as string[],
  turn: 0,
  used: new Map<string, number[]>(),
};

export function resetAiContext() {
  ctx.lastFileIds = [];
  ctx.lastPlaylistId = null;
  ctx.pending = null;
  ctx.undo = [];
  ctx.lastIntent = "";
  ctx.turn = 0;
}

export function getAiStats() {
  return { version: "NLU 2.0", sizeBytes: 0, sizeMB: 0, totalCommands: 0, totalIntents: 50, loaded: true, loadTimeMs: 0 };
}

const S = () => useMediaStore.getState();
const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 10)}`;

/* ───────────────────────── الصوت: ردود متنوعة ───────────────────────── */

type V3 = Record<Style, string[]>;

function pickVariant(key: string, arr: string[]): string {
  const used = ctx.used.get(key) ?? [];
  const pool = arr.map((_, i) => i).filter((i) => !used.includes(i));
  const i = (pool.length ? pool : arr.map((_, k) => k))[Math.floor(Math.random() * (pool.length || arr.length))];
  ctx.used.set(key, [...used.slice(-Math.min(3, arr.length - 1)), i]);
  return arr[i];
}

const OPEN: V3 = {
  eg: ["تمام", "حاضر", "أبشر", "ماشي", "من عيوني", "على طول", "يلا", "عيني", "اتفضل", "تم", "حلو", "طيب"],
  ar: ["حسناً", "بالتأكيد", "تم", "أمرك", "على الفور", "بكل سرور", "حاضر", "فهمت"],
  en: ["Sure", "Done", "On it", "Got it", "Alright", "Okay", "You got it", "Absolutely"],
};
const CLOSE: V3 = {
  eg: ["", "", "", "لو عايز حاجة تانية قولي.", "وأنا موجود لو احتجت حاجة.", "ولا يهمك.", "تحت أمرك."],
  ar: ["", "", "", "أنا بخدمتك إن احتجت شيئاً آخر.", "هل تريد شيئاً آخر؟"],
  en: ["", "", "", "Anything else?", "Just say the word.", "Happy to help more."],
};

const T: Record<string, V3> = {
  play: {
    eg: ["شغلت «{t}»{a}", "دلوقتي شغال «{t}»{a}", "«{t}»{a} شغالة يا باشا", "حطيتلك «{t}»{a}", "بدأت «{t}»{a}", "ماشي، «{t}»{a} اشتغلت"],
    ar: ["تم تشغيل «{t}»{a}", "يعمل الآن «{t}»{a}", "بدأتُ تشغيل «{t}»{a}", "«{t}»{a} قيد التشغيل الآن"],
    en: ["Playing “{t}”{a}", "Now playing “{t}”{a}", "Started “{t}”{a}", "“{t}”{a} is on"],
  },
  play_queue: {
    eg: ["شغلت «{t}»{a} وحطيت {n} حاجة تانية في الدور", "بدأت «{t}»{a} وفي {n} ورا كده", "«{t}»{a} شغالة ومعاها {n} في الطابور"],
    ar: ["شغّلت «{t}»{a} وأضفت {n} مقطعاً إلى الدور", "بدأ «{t}»{a} ومعه {n} في قائمة الانتظار"],
    en: ["Playing “{t}”{a} with {n} more queued", "Started “{t}”{a}; {n} more lined up"],
  },
  pause: { eg: ["وقفت التشغيل", "خلاص وقفت", "مؤقتاً وقفت", "وقفتها"], ar: ["تم إيقاف التشغيل مؤقتاً", "أوقفت التشغيل", "توقف التشغيل"], en: ["Paused", "Playback paused", "Holding it right there"] },
  resume: { eg: ["كملت من مكان ما وقفنا", "رجعت التشغيل", "كمّلنا"], ar: ["استأنفت التشغيل", "تابعنا التشغيل"], en: ["Resumed", "Back to playing", "Continuing"] },
  next: { eg: ["عديت للي بعده: «{t}»", "التالية: «{t}»", "اللي بعده «{t}»"], ar: ["انتقلت إلى «{t}»", "التالي: «{t}»"], en: ["Next up: “{t}”", "Skipped to “{t}”", "Moving on to “{t}”"] },
  prev: { eg: ["رجعت لـ«{t}»", "السابقة «{t}»", "اللي قبلها «{t}»"], ar: ["عدت إلى «{t}»", "السابق: «{t}»"], en: ["Back to “{t}”", "Previous: “{t}”"] },
  seek_fwd: { eg: ["قدمت {s}", "رحت {s} قدام", "{s} للأمام"], ar: ["قدّمت {s}", "تقدمت {s}"], en: ["Skipped ahead {s}", "Forward {s}", "Jumped {s} ahead"] },
  seek_back: { eg: ["رجعت {s}", "رجعتك {s} لورا", "{s} للخلف"], ar: ["أرجعت {s}", "رجعتُ {s} إلى الخلف"], en: ["Rewound {s}", "Back {s}", "Went {s} back"] },
  seek_to: { eg: ["روحت لـ {s}", "وصلتك لـ {s}"], ar: ["انتقلت إلى {s}"], en: ["Jumped to {s}", "Seeked to {s}"] },
  volume: { eg: ["الصوت بقى {p}%", "ظبطت الصوت على {p}%", "{p}% كده"], ar: ["أصبح الصوت {p}%", "ضبطت الصوت على {p}%"], en: ["Volume is {p}%", "Set volume to {p}%", "{p}% it is"] },
  mute: { eg: ["كتمت الصوت", "الصوت اتكتم"], ar: ["تم كتم الصوت"], en: ["Muted", "Sound off"] },
  unmute: { eg: ["فكيت الكتم", "الصوت رجع"], ar: ["أعدت الصوت"], en: ["Unmuted", "Sound is back"] },
  speed: { eg: ["السرعة بقت {x}x", "خليت السرعة {x}x"], ar: ["أصبحت السرعة {x}x"], en: ["Speed is now {x}x", "Playback speed {x}x"] },
  repeat_one: { eg: ["هكرر الملف ده لحد ما تقولي كفاية", "تكرار الملف شغال", "هعيد نفس الملف"], ar: ["فعّلت تكرار الملف الحالي"], en: ["Repeating this track", "Track repeat on"] },
  repeat_all: { eg: ["هكرر القايمة كلها", "تكرار الكل شغال"], ar: ["فعّلت تكرار القائمة بالكامل"], en: ["Repeating the whole queue", "Repeat all on"] },
  repeat_off: { eg: ["وقفت التكرار", "من غير تكرار"], ar: ["أوقفت التكرار"], en: ["Repeat off", "No more repeating"] },
  shuffle_on: { eg: ["التشغيل العشوائي شغال", "خلطتلك الترتيب"], ar: ["فعّلت التشغيل العشوائي"], en: ["Shuffle on", "Shuffled the order"] },
  shuffle_off: { eg: ["رجعت الترتيب العادي", "وقفت العشوائي"], ar: ["عطّلت التشغيل العشوائي"], en: ["Shuffle off", "Back to normal order"] },
  timer_set: { eg: ["هقفل التشغيل بعد {s}", "مؤقت النوم اتضبط على {s}", "تمام، بعد {s} هوقف الموسيقى"], ar: ["سيتوقف التشغيل بعد {s}", "ضبطت مؤقت النوم على {s}"], en: ["I'll stop playback in {s}", "Sleep timer set for {s}"] },
  timer_eot: { eg: ["هوقف عند آخر الملف الحالي", "المؤقت هيقفل في نهاية الأغنية دي"], ar: ["سيتوقف التشغيل عند نهاية الملف الحالي"], en: ["I'll stop at the end of this track"] },
  timer_cancel: { eg: ["لغيت مؤقت النوم", "المؤقت اتلغى"], ar: ["أُلغي مؤقت النوم"], en: ["Sleep timer canceled", "Timer cleared"] },
  nav: { eg: ["فتحتلك {t}", "أهو {t}", "روحنا {t}"], ar: ["فتحت {t}", "انتقلت إلى {t}"], en: ["Opened {t}", "Here's {t}", "Switched to {t}"] },
  fav_add: { eg: ["ضفت «{t}» للمفضلة ⭐", "«{t}» بقت في المفضلة"], ar: ["أضفت «{t}» إلى المفضلة"], en: ["Added “{t}” to favorites", "“{t}” is now a favorite"] },
  fav_remove: { eg: ["شلت «{t}» من المفضلة"], ar: ["أزلت «{t}» من المفضلة"], en: ["Removed “{t}” from favorites"] },
  pl_create: { eg: ["عملت قايمة «{n}»", "قايمة «{n}» جاهزة", "اتعملت قايمة جديدة اسمها «{n}»"], ar: ["أنشأت قائمة «{n}»", "قائمة «{n}» جاهزة"], en: ["Created playlist “{n}”", "Playlist “{n}” is ready"] },
  pl_add: { eg: ["ضفت {c} لقايمة «{n}»", "{c} دخلوا قايمة «{n}»"], ar: ["أضفت {c} إلى «{n}»"], en: ["Added {c} to “{n}”", "{c} now in “{n}”"] },
  pl_remove: { eg: ["شلت «{t}» من قايمة «{n}» (الملف الأصلي زي ما هو)", "«{t}» خرجت من «{n}» من غير ما الملف يتمسح"], ar: ["أزلت «{t}» من «{n}» دون حذف الملف الأصلي"], en: ["Removed “{t}” from “{n}” (the file itself is untouched)"] },
  pl_play: { eg: ["شغلت قايمة «{n}» ({c} ملف)", "قايمة «{n}» اشتغلت"], ar: ["شغّلت قائمة «{n}» ({c} ملف)"], en: ["Playing “{n}” ({c} items)"] },
  pl_delete: { eg: ["مسحت قايمة «{n}» (الملفات سليمة)"], ar: ["حذفت قائمة «{n}» والملفات سليمة"], en: ["Deleted playlist “{n}” (files untouched)"] },
  pl_rename: { eg: ["غيرت اسم القايمة لـ «{n}»"], ar: ["غيّرت اسم القائمة إلى «{n}»"], en: ["Renamed the playlist to “{n}”"] },
  pl_reorder: { eg: ["رتبت القايمة زي ما قلت"], ar: ["أعدت ترتيب القائمة"], en: ["Reordered the playlist"] },
  rename: { eg: ["غيرت اسم «{o}» لـ «{n}»", "«{o}» بقى «{n}»"], ar: ["غيّرت اسم «{o}» إلى «{n}»"], en: ["Renamed “{o}” to “{n}”"] },
  artist: { eg: ["الفنان بقى «{n}» في «{t}»", "حدثت الفنان لـ «{n}»"], ar: ["أصبح الفنان «{n}» لـ «{t}»"], en: ["Artist of “{t}” is now “{n}”"] },
  album: { eg: ["الألبوم بقى «{n}» في «{t}»"], ar: ["أصبح الألبوم «{n}» لـ «{t}»"], en: ["Album of “{t}” is now “{n}”"] },
  cover: { eg: ["غيرت غلاف «{t}»", "الغلاف الجديد اتحط على «{t}»"], ar: ["حدّثت غلاف «{t}»"], en: ["Updated the cover of “{t}”"] },
  need_cover: { eg: ["تمام، ابعتلي الصورة اللي عايزها غلاف لـ «{t}»", "ابعتلي الصورة وأنا أحطها غلاف لـ «{t}»"], ar: ["أرسل لي الصورة التي تريدها غلافاً لـ «{t}»"], en: ["Send me the image you want as the cover for “{t}”"] },
  delete: { eg: ["نقلت «{t}» لسلة المحذوفات — تقدر ترجعه لو غيرت رأيك", "«{t}» راحت لسلة المحذوفات"], ar: ["نقلت «{t}» إلى سلة المحذوفات ويمكن استرجاعه"], en: ["Moved “{t}” to Trash — you can restore it"] },
  restore: { eg: ["رجعت «{t}» مكانه تاني", "«{t}» رجع للمكتبة"], ar: ["استعدت «{t}» إلى المكتبة"], en: ["Restored “{t}” to your library"] },
  folder: { eg: ["عملت مجلد «{n}»"], ar: ["أنشأت مجلد «{n}»"], en: ["Created folder “{n}”"] },
  move: { eg: ["نقلت {c} لمجلد «{n}»"], ar: ["نقلت {c} إلى مجلد «{n}»"], en: ["Moved {c} to “{n}”"] },
  theme: { eg: ["غيرت الثيم لـ «{n}»", "الثيم بقى «{n}»"], ar: ["طبّقت ثيم «{n}»"], en: ["Switched to the “{n}” theme"] },
  palette: { eg: ["لون التطبيق بقى «{n}»"], ar: ["طبّقت مجموعة الألوان «{n}»"], en: ["Applied the “{n}” palette"] },
  lang: { eg: ["غيرت اللغة"], ar: ["غيّرت اللغة"], en: ["Language switched"] },
  none: {
    eg: ["مش لاقي حاجة اسمها «{q}» في مكتبتك", "دورت على «{q}» ومفيش نتيجة", "ملقتش «{q}»… جرب اسم تاني أو جزء من الاسم؟"],
    ar: ["لم أجد ما يطابق «{q}» في مكتبتك", "لا توجد نتائج لـ «{q}»"],
    en: ["I couldn't find “{q}” in your library", "No match for “{q}” — try part of the name?"],
  },
  nothing_playing: { eg: ["مفيش حاجة شغالة دلوقتي", "مفيش ملف شغال حالياً"], ar: ["لا يوجد ملف قيد التشغيل حالياً"], en: ["Nothing is playing right now"] },
  empty_library: { eg: ["المكتبة فاضية لسه — استورد ملفات أو اربط مجلد من زر الاستيراد"], ar: ["مكتبتك فارغة بعد؛ استورد ملفات أو اربط مجلداً"], en: ["Your library is empty — import files or link a folder first"] },
  ask_which: { eg: ["لقيت أكتر من واحد قريب من «{q}» — تقصد أنهي؟", "في كذا ملف شبه «{q}»، اختار اللي تقصده:"], ar: ["وجدت أكثر من ملف يطابق «{q}» — أيّها تقصد؟"], en: ["I found a few matches for “{q}” — which one?"] },
  canceled: { eg: ["تمام، ماعملتش حاجة", "خلاص، لغيت الموضوع"], ar: ["حسناً، ألغيت الطلب"], en: ["Okay, nothing was done", "Canceled"] },
  nothing_undo: { eg: ["مفيش حاجة أتراجع عنها دلوقتي", "مفيش عملية أقدر أرجعها"], ar: ["لا توجد عملية لأتراجع عنها"], en: ["There's nothing to undo right now"] },
  undone: { eg: ["رجعت الوضع زي ما كان: {l}"], ar: ["تراجعت عن: {l}"], en: ["Undone: {l}"] },
  greet: {
    eg: ["أهلاً بيك! عايز تسمع إيه؟", "هلا والله، أؤمرني", "يا أهلاً — شغللك حاجة ولا ننظم المكتبة؟"],
    ar: ["أهلاً بك! بماذا أساعدك؟", "مرحباً، أنا جاهز لخدمتك"],
    en: ["Hey! What shall we play?", "Hi there — music, videos, or some library tidying?"],
  },
  thanks: { eg: ["العفو يا باشا", "ولا يهمك", "في الخدمة دايماً"], ar: ["العفو، سعيد بمساعدتك", "على الرحب والسعة"], en: ["You're welcome!", "Anytime!", "Glad to help"] },
  who: {
    eg: ["أنا مساعد USE PLAYER، شغال عندك على الجهاز نفسه من غير إنترنت — بشغّل وأنظم وأعدّل ملفاتك. تطوير Joseph MR."],
    ar: ["أنا مساعد USE PLAYER، أعمل محلياً على جهازك دون إنترنت: أشغّل وأنظّم وأعدّل ملفاتك. تطوير Joseph MR."],
    en: ["I'm the USE PLAYER assistant — I run fully on your device, offline: I play, organize and edit your files. Built by Joseph MR."],
  },
  unknown: {
    eg: ["مش متأكد فهمت قصدك — ممكن توضحها شوية؟", "ملقتش اللي تقصده بالظبط، جرب تقولها بشكل تاني؟", "ممكن أساعدك بس محتاج تفاصيل أكتر"],
    ar: ["لم أتأكد من قصدك، هل توضح أكثر؟", "أحتاج مزيداً من التفاصيل لأنفذ طلبك"],
    en: ["I'm not sure what you mean — could you rephrase?", "Could you give me a bit more detail?"],
  },
  error: { eg: ["حصلت مشكلة وأنا بنفذ ده"], ar: ["حدثت مشكلة أثناء التنفيذ"], en: ["Something went wrong while doing that"] },
  thinking_on: { eg: ["فعلت وضع Thinking — هحلل الطلبات المعقدة خطوة خطوة وأتحقق من كل نتيجة"], ar: ["فعّلت وضع Thinking: تحليل أعمق وتحقق من كل نتيجة"], en: ["Thinking mode on — deeper analysis and result verification"] },
  thinking_off: { eg: ["قفلت وضع Thinking"], ar: ["أوقفت وضع Thinking"], en: ["Thinking mode off"] },
};

function say(key: string, style: Style, vars: Record<string, string | number> = {}, decorate = false): string {
  const tone = usePrefs.getState().aiTone;
  const st: Style = tone === "egyptian" ? "eg" : tone === "msa" ? "ar" : tone === "english" ? "en" : style;
  const bank = T[key]?.[st] ?? T[key]?.ar ?? [key];
  let text = pickVariant(`${key}:${st}`, bank);
  for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v));
  if (decorate && Math.random() < 0.45) {
    const o = pickVariant(`open:${st}`, OPEN[st]);
    text = st === "en" ? `${o} — ${text}` : `${o}، ${text}`;
  }
  if (decorate && Math.random() < 0.3) {
    const c = pickVariant(`close:${st}`, CLOSE[st]);
    if (c) text += ` ${c}`;
  }
  return text;
}

/* ───────────────────────── المكتبة والبحث ───────────────────────── */

const library = () => S().media.filter((m) => !m.isTrashed);
const trashed = () => S().media.filter((m) => m.isTrashed).sort((a, b) => (b.trashedAt ?? "").localeCompare(a.trashedAt ?? ""));

function card(m: MediaFileItem, badge?: string): AiCard {
  const folder = S().folders.find((f) => f.id === m.folderId)?.name;
  return {
    id: m.id, title: m.title, subtitle: [m.artist, m.album].filter(Boolean).join(" · ") || m.originalName,
    coverUrl: m.coverUrl, category: m.category, duration: m.durationSec, folder, badge: badge ?? m.extension.toUpperCase(),
  };
}

interface Cand { item: MediaFileItem; score: number; via: string }

function searchFiles(query: string, opts: { marker?: string | null; category?: string; pool?: MediaFileItem[] } = {}): Cand[] {
  const q = norm(query);
  if (!q) return [];
  const pool = opts.pool ?? library();
  const out: Cand[] = [];
  for (const m of pool) {
    if (opts.category && opts.category !== "any" && m.category !== opts.category && !(opts.category === "audio" && m.category === "video" && false)) continue;
    const sTitle = similarity(q, m.title);
    const sName = similarity(q, m.originalName) * 0.97;
    const sArtist = m.artist ? similarity(q, m.artist) * (opts.marker === "artist" ? 1.04 : 0.93) : 0;
    const sAlbum = m.album ? similarity(q, m.album) * (opts.marker === "album" ? 1.04 : 0.9) : 0;
    const sFolder = opts.marker === "folder" ? similarity(q, S().folders.find((f) => f.id === m.folderId)?.name ?? "") : 0;
    const best = Math.max(sTitle, sName, sArtist, sAlbum, sFolder);
    if (best >= 0.52) out.push({ item: m, score: Math.min(1, best), via: best === sArtist ? "artist" : best === sAlbum ? "album" : best === sFolder ? "folder" : "title" });
  }
  return out.sort((a, b) => b.score - a.score);
}

const sameVia = (c: Cand[]) => c.length > 0 && c[0].via;

function pickByHint(options: MediaFileItem[], text: string, ordinal?: number): MediaFileItem | null {
  const n = norm(text);
  if (ordinal && options[ordinal - 1]) return options[ordinal - 1];
  const sorted = [...options];
  if (/(اطول|الاطول|longest|longer)/.test(n)) return sorted.sort((a, b) => b.durationSec - a.durationSec)[0];
  if (/(اقصر|الاقصر|shortest|shorter)/.test(n)) return sorted.sort((a, b) => a.durationSec - b.durationSec)[0];
  if (/(احدث|الاحدث|newest|latest|الجديد)/.test(n)) return sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (/(اقدم|الاقدم|oldest)/.test(n)) return sorted.sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (/(امبارح|yesterday)/.test(n)) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    const key = y.toDateString();
    const hit = options.find((o) => o.lastPlayedAt && new Date(o.lastPlayedAt).toDateString() === key);
    if (hit) return hit;
  }
  if (/(كان شغال|اخر حاجه|اللي كان|last played|was playing)/.test(n)) {
    const hit = [...options].filter((o) => o.lastPlayedAt).sort((a, b) => b.lastPlayedAt!.localeCompare(a.lastPlayedAt!))[0];
    if (hit) return hit;
  }
  const scored = options.map((o) => {
    const folder = S().folders.find((f) => f.id === o.folderId)?.name ?? "";
    const s = Math.max(similarity(n, o.artist), similarity(n, o.album), similarity(n, folder), similarity(n, o.title), similarity(n, o.extension));
    return { o, s };
  }).sort((a, b) => b.s - a.s);
  if (scored[0] && scored[0].s >= 0.55 && (!scored[1] || scored[0].s - scored[1].s > 0.05)) return scored[0].o;
  return null;
}

/* ───────────────────────── Reply builders ───────────────────────── */

const fileTitle = (m: MediaFileItem) => m.title;
function fmtSecs(sec: number, st: Style): string {
  if (sec >= 3600 && sec % 3600 === 0) return st === "en" ? `${sec / 3600} h` : `${sec / 3600} ساعة`;
  if (sec >= 60 && sec % 60 === 0) return st === "en" ? `${sec / 60} min` : `${sec / 60} دقيقة`;
  return st === "en" ? `${sec} s` : `${sec} ثانية`;
}

function remember(files: MediaFileItem[]) {
  ctx.lastFileIds = files.map((f) => f.id);
}

function currentItem(): MediaFileItem | null {
  const s = S();
  const id = s.playback.activeMediaId ?? s.playback.activeVideoId ?? s.playback.activeDocId;
  return id ? s.media.find((m) => m.id === id) ?? null : null;
}

function referenced(slots: Clause["slots"]): MediaFileItem[] {
  // الضمائر: آخر ملفات ذُكرت، وإلا الملف الحالي
  const last = ctx.lastFileIds.map((id) => S().media.find((m) => m.id === id)).filter((m): m is MediaFileItem => !!m);
  if (last.length) return last;
  void slots;
  const cur = currentItem();
  return cur ? [cur] : [];
}

async function ensureVerified(label: string, ok: boolean, steps: Step[] | null, onSteps?: StepFn) {
  if (!steps) return;
  steps.push({ label, status: ok ? "ok" : "fail" });
  onSteps?.([...steps]);
}

/* ───────────────────────── تنفيذ النوايا ───────────────────────── */

async function playItems(items: MediaFileItem[], style: Style, startIndex = 0): Promise<Reply> {
  const s = S();
  const item = items[startIndex] ?? items[0];
  const queue = items.filter((i) => i.category === item.category).map((i) => i.id);
  if (item.category === "audio") await s.playAudio(item, queue);
  else await s.openMedia(item);
  await new Promise((r) => setTimeout(r, 60));
  const st = S();
  const active = item.category === "audio" ? st.playback.activeMediaId : item.category === "video" ? st.playback.activeVideoId : item.category === "document" ? st.playback.activeDocId : st.lightboxMediaId;
  if (active !== item.id) {
    return { text: style === "en" ? `I tried to open “${item.title}” but it didn't start — check its permission or storage in Settings → Storage.` : `حاولت أفتح «${item.title}» لكنه ما اشتغلش — راجع الصلاحية/التخزين من الإعدادات ← التخزين.`, cards: [card(item)], files: [item] };
  }
  remember([item]);
  const more = queue.length - 1;
  const artist = item.artist ? ` — ${item.artist}` : "";
  const text = more > 0 && item.category === "audio" ? say("play_queue", style, { t: fileTitle(item), a: artist, n: more }, true) : say("play", style, { t: fileTitle(item), a: artist }, true);
  return { text, cards: [card(item, "▶")], files: [item], suggestions: style === "en" ? ["Next", "Repeat this", "Add to favorites"] : ["التالي", "كرر دي", "ضيفها للمفضلة"] };
}

function choiceReply(q: string, items: MediaFileItem[], style: Style, apply: (m: MediaFileItem) => Promise<Reply>): Reply {
  const opts = items.slice(0, 6);
  const msgId = rid("ai");
  ctx.pending = { kind: "choice", msgId, options: opts, apply, created: Date.now() };
  remember(opts);
  return {
    text: say("ask_which", style, { q }),
    choices: { prompt: say("ask_which", style, { q }), options: opts.map((m) => ({ id: m.id, card: card(m) })) },
    suggestions: style === "en" ? ["the first", "the second", "the longest one", "no, another"] : ["الأول", "التاني", "اللي مدته أطول", "لا، غيره"],
    files: opts,
  };
}

async function handleClause(cl: Clause, style: Style, attach: string | null, think: boolean, steps: Step[], onSteps?: StepFn): Promise<Reply> {
  const s = S();
  const sl = cl.slots;
  const P = s.playback;
  const lib = library();
  const push = (label: string, status: Step["status"] = "ok") => {
    if (!think) return;
    steps.push({ label, status });
    onSteps?.([...steps]);
  };
  const tr = (ar: string, en: string) => (style === "en" ? en : ar);

  switch (cl.intent) {
    case "greet":
      return { text: say("greet", style), suggestions: tr("شغل أي أغنية|كام أغنية عندي؟|افتح الإعدادات", "Play any song|How many songs do I have?|Open settings").split("|") };
    case "thanks":
      return { text: say("thanks", style) };
    case "who":
      return { text: say("who", style) };

    case "help":
      return {
        text: tr(
          "أقدر: تشغيل ملفاتك بالاسم أو الفنان أو الألبوم (حتى بصياغة عامية)، التحكم في الصوت والسرعة والزمن والتكرار والعشوائي، قوائم التشغيل (إنشاء/إضافة/حذف/ترتيب)، تعديل الاسم والفنان والألبوم والغلاف، الحذف والاسترجاع، المجلدات والمفضلة، مؤقت النوم، تغيير الثيم والألوان، فتح الصفحات والإعدادات، وشرح أرقام الأخطاء. وأقدر أنفذ أكتر من أمر في رسالة واحدة.",
          "I can play files by name/artist/album, control volume/speed/seek/repeat/shuffle, manage playlists, edit names/artists/albums/covers, delete & restore, folders & favorites, sleep timer, themes & colors, open pages/settings, and explain error codes — several commands in one message."
        ),
        suggestions: tr("شغل أي أغنية|اعمل قائمة تشغيل اسمها سهر|غير الثيم", "Play any song|Create a playlist called Chill|Change theme").split("|"),
      };

    case "thinking_mode": {
      const on = sl.value === "on";
      s.setAiThinking(on);
      usePrefs.getState().set({ aiThinking: on });
      return { text: say(on ? "thinking_on" : "thinking_off", style) };
    }

    case "affirm": {
      const p = ctx.pending;
      if (p?.kind === "confirm" && p.run) {
        ctx.pending = null;
        return p.run();
      }
      if (p?.kind === "choice" && p.options?.[0]) {
        ctx.pending = null;
        return p.apply!(p.options[0]);
      }
      return { text: tr("تمام 👍 — تحب أعمل إيه بعد كده؟", "Great 👍 — what next?"), suggestions: [] };
    }
    case "deny": {
      if (ctx.pending) {
        ctx.pending = null;
        return { text: say("canceled", style) };
      }
      return { text: tr("ماشي. قولي تحب أعمل إيه بدل كده.", "No problem. Tell me what you'd rather do.") };
    }

    case "undo": {
      if (ctx.pending) {
        ctx.pending = null;
        return { text: say("canceled", style) };
      }
      const u = ctx.undo.pop();
      if (!u) return { text: say("nothing_undo", style) };
      await u.run();
      return { text: say("undone", style, { l: u.label }) };
    }

    case "choose":
    case "correct": {
      const p = ctx.pending;
      if (p?.kind === "choice" && p.options && p.apply) {
        const text = sl.query ?? "";
        const pick = pickByHint(p.options, text, sl.ordinal);
        if (!pick) return { text: tr("مش قادر أحدد الاختيار — اضغط على الكارت أو قول الرقم (الأول/التاني).", "I couldn't tell which — tap a card or say first/second.") };
        ctx.pending = null;
        return p.apply(pick);
      }
      // تصحيح لآخر عملية: «لا قصدي التاني» → اختر ثاني أقرب مرشح للاستعلام السابق
      const alt = ctx.lastQueryItems;
      if (cl.intent === "correct" && alt.length > 1) {
        const target = S().media.find((m) => m.id === alt[Math.min(alt.length - 1, (sl.ordinal ?? 2) - 1)]);
        if (target) return playItems([target], style);
      }
      return { text: tr("مفيش اختيارات معلّقة دلوقتي. قولي إيه اللي تقصده بالظبط؟", "There's nothing pending to choose from. What exactly did you mean?") };
    }

    case "diagnose": {
      push("البحث عن الحادثة في سجل التشخيص");
      const code = sl.code;
      const rec = code ? await findDiagnostic(code) : (await listDiagnostics())[0] ?? null;
      if (!rec) {
        return { text: code ? tr(`مفيش حادثة مسجلة بالرقم ${code} في سجل التشخيص على جهازك. لو الرقم من جهاز تاني فمقدرش أتحقق منه — وما أقدرش أخمّن سبب مش موجود.`, `No incident with ${code} exists in this device's diagnostic log, so I can't verify it.`) : tr("سجل التشخيص فاضي — مفيش أخطاء مسجلة.", "The diagnostic log is empty — no errors recorded.") };
      }
      const reason = rec.code.slice(-2);
      const risk = rec.op === "import" || rec.op === "export" ? "ملفاتك الأصلية لم تُمس (الاستيراد/التصدير للقراءة فقط من المصدر)." : reason === "03" ? "لا فقد في بيانات موجودة، لكن لن تُحفظ بيانات جديدة حتى تتوفر مساحة." : rec.op === "storage" ? "يوجد احتمال أن مرجع ملف واحد تالف؛ بقية الملفات سليمة." : "لا خطورة معروفة على ملفاتك.";
      const fix =
        reason === "02" ? "جدّد الصلاحية من الإعدادات ← التخزين (زر «تجديد الصلاحية»)."
        : reason === "01" ? "افتح الإعدادات ← التخزين ← «الملفات المفقودة» لإعادة الربط، أو أعد استيراد الملف."
        : reason === "03" ? "احذف الملفات المؤقتة أو بعض الملفات من الإعدادات ← التخزين ← تنظيف."
        : reason === "04" ? "العملية أُلغيت بواسطتك؛ أعد المحاولة عند الحاجة."
        : "أعد المحاولة؛ إن تكرر الخطأ شاركني الرقم لأتتبعه.";
      const auto = reason === "02" || reason === "01";
      return {
        diagnosticCode: rec.code,
        text:
          `**خطأ ${rec.code}** (${rec.id})\n` +
          `1) ماذا حدث: فشلت عملية «${OP_LABELS_AR[rec.op]}» في مرحلة «${rec.stage}» بتاريخ ${new Date(rec.at).toLocaleString("ar-EG")}.\n` +
          `2) السبب ${rec.certainty === "certain" ? "المؤكد" : rec.certainty === "likely" ? "المحتمل" : "غير المؤكد"}: ${rec.reasonText}.\n` +
          `3) تفاصيل تقنية: ${rec.exceptionName} — ${rec.exceptionMessage || "بدون رسالة"}.\n` +
          `4) المسؤول: ${rec.op === "fs" || reason === "02" ? "الوصول لملفات الجهاز/الصلاحيات" : rec.op === "storage" ? "طبقة التخزين" : OP_LABELS_AR[rec.op]}.\n` +
          `5) الخطورة على ملفاتك: ${risk}\n` +
          `6) الحل: ${fix}\n` +
          `7) إصلاح تلقائي: ${auto ? "أقدر أفتح لك صفحة التخزين مباشرة لتنفيذ الحل." : "لا، يحتاج إجراءً منك."}` +
          (rec.certainty !== "certain" ? "\n(ملاحظة: السبب «محتمل» وليس مؤكداً.)" : ""),
        suggestions: auto ? ["افتح التخزين"] : [],
      };
    }

    case "stats": {
      const by = (c: string) => lib.filter((m) => m.category === c).length;
      return { text: tr(`عندك ${lib.length} ملف: ${by("audio")} صوتي، ${by("video")} فيديو، ${by("image")} صورة، ${by("document")} مستند${trashed().length ? `، و${trashed().length} في المحذوفات` : ""}. و${s.playlists.filter((p) => !p.isSmart).length} قائمة تشغيل.`, `You have ${lib.length} files: ${by("audio")} audio, ${by("video")} video, ${by("image")} images, ${by("document")} documents; ${s.playlists.filter((p) => !p.isSmart).length} playlists.`) };
    }

    case "navigate": {
      const tab = (sl.tab ?? "home") as Parameters<typeof s.setActiveTab>[0];
      s.setActiveTab(tab);
      const name = ({ home: "الرئيسية", player: "المشغل", songs: "الأغاني", artists: "الفنانين", albums: "الألبومات", playlists: "قوائم التشغيل", folders: "المجلدات", videos: "الفيديوهات", images: "الصور", documents: "المستندات", favorites: "المفضلة", equalizer: "المعادل", ai: "المساعد", storage: "التخزين", trash: "المحذوفات" } as Record<string, string>)[tab] ?? tab;
      return { text: say("nav", style, { t: name }, true) };
    }
    case "open_settings": {
      s.setSettingsOpen(true, sl.field === "danger" ? "danger" : sl.field === "appearance" ? "appearance" : sl.tab === "storage" ? "storage" : "general");
      return { text: tr("فتحت الإعدادات.", "Opened Settings.") };
    }

    case "play": {
      if (lib.length === 0) return { text: say("empty_library", style) };
      push("تحديد الهدف: تشغيل");
      if (sl.any) {
        const cat = sl.mode ?? "audio";
        const pool = lib.filter((m) => m.category === cat);
        const use = pool.length ? pool : lib.filter((m) => m.category === "audio" || m.category === "video");
        if (!use.length) return { text: say("empty_library", style) };
        const pick = use[Math.floor(Math.random() * use.length)];
        push(`اختيار ملف متاح عشوائياً من ${use.length}`);
        return playItems([pick, ...use.filter((m) => m.id !== pick.id)], style);
      }
      if (!sl.query) {
        if (sl.pronoun) {
          const refd = referenced(sl);
          if (refd[0]) return playItems(refd, style);
        }
        if (!P.isPlaying && P.activeMediaId) { s.updatePlayback({ isPlaying: true }, true); return { text: say("resume", style) }; }
        return { text: tr("تحب أشغل إيه؟ ممكن تقول اسم أغنية أو فنان — أو «شغل أي أغنية».", "What should I play? Name a song or artist — or say “play any song”."), suggestions: tr("شغل أي أغنية", "Play any song").split("|") };
      }
      const cat = sl.mode === "video" || sl.mode === "image" || sl.mode === "document" ? sl.mode : undefined;
      // قوائم تشغيل ومجلدات بالاسم
      if (sl.marker === "playlist" || sl.marker === "folder") {
        const pl = s.playlists.map((p) => ({ p, sc: similarity(sl.query!, p.name) })).sort((a, b) => b.sc - a.sc)[0];
        if (sl.marker === "playlist" && pl && pl.sc >= 0.55 && pl.p.itemIds.length) {
          const items = pl.p.itemIds.map((id) => s.media.find((m) => m.id === id)).filter((m): m is MediaFileItem => !!m);
          ctx.lastPlaylistId = pl.p.id;
          return { ...(await playItems(items, style)), text: say("pl_play", style, { n: pl.p.name, c: items.length }, true) };
        }
      }
      const found = searchFiles(sl.query, { marker: sl.marker, category: cat });
      push(`بحث في المكتبة: ${found.length} نتيجة محتملة`, found.length ? "ok" : "warn");
      if (!found.length) {
        // ربما اسم قائمة
        const pl = s.playlists.map((p) => ({ p, sc: similarity(sl.query!, p.name) })).sort((a, b) => b.sc - a.sc)[0];
        if (pl && pl.sc >= 0.7 && pl.p.itemIds.length) {
          const items = pl.p.itemIds.map((id) => s.media.find((m) => m.id === id)).filter((m): m is MediaFileItem => !!m);
          ctx.lastPlaylistId = pl.p.id;
          return { ...(await playItems(items, style)), text: say("pl_play", style, { n: pl.p.name, c: items.length }, true) };
        }
        return { text: say("none", style, { q: sl.query }), suggestions: tr("شغل أي أغنية|كام أغنية عندي؟", "Play any song|How many songs do I have?").split("|") };
      }
      const top = found[0];
      ctx.lastQueryItems = found.slice(0, 6).map((f) => f.item.id);
      // مجموعة (فنان/ألبوم) → شغّل كل مقاطعه
      if (top.via === "artist" || top.via === "album") {
        const group = found.filter((f) => f.via === top.via && similarity(top.via === "artist" ? top.item.artist : top.item.album, top.via === "artist" ? f.item.artist : f.item.album) > 0.9).map((f) => f.item);
        const items = group.length ? group : [top.item];
        const ordered = sl.any ? [...items].sort(() => Math.random() - 0.5) : items;
        const pickI = Math.floor(Math.random() * ordered.length);
        push(`تطابق ${top.via === "artist" ? "فنان" : "ألبوم"}: ${items.length} ملف`);
        return playItems([ordered[pickI], ...ordered.filter((_, i) => i !== pickI)], style);
      }
      // غموض: عدة نتائج متقاربة
      const near = found.filter((f) => f.score >= top.score - 0.06 && f.score >= 0.6);
      const dupTitles = near.length > 1;
      if (dupTitles && top.score < 0.995) {
        push(`غموض: ${near.length} ملفات متقاربة`, "warn");
        return choiceReply(sl.query, near.map((n) => n.item), style, (m) => playItems([m], style));
      }
      if (top.score < 0.62) {
        return choiceReply(sl.query, found.slice(0, 4).map((f) => f.item), style, (m) => playItems([m], style));
      }
      return playItems([top.item, ...found.slice(1, 8).map((f) => f.item)], style);
    }

    case "pause":
      if (!P.isPlaying && !P.activeMediaId && !P.activeVideoId) return { text: say("nothing_playing", style) };
      s.updatePlayback({ isPlaying: false }, true);
      return { text: say("pause", style, {}, true) };
    case "resume": {
      if (!P.activeMediaId) {
        const any = lib.find((m) => m.category === "audio");
        if (!any) return { text: say("nothing_playing", style) };
        return playItems([any], style);
      }
      s.updatePlayback({ isPlaying: true }, true);
      return { text: say("resume", style, {}, true) };
    }
    case "next": case "prev": {
      if (!P.activeMediaId) return { text: say("nothing_playing", style) };
      const before = P.activeMediaId;
      if (cl.intent === "next") await s.playNext(); else await s.playPrev();
      await new Promise((r) => setTimeout(r, 40));
      const now = S().media.find((m) => m.id === S().playback.activeMediaId);
      if (!now || now.id === before) return { text: tr("مفيش ملف تاني في الدور.", "There's nothing else in the queue.") };
      remember([now]);
      return { text: say(cl.intent, style, { t: now.title }, true), cards: [card(now)], files: [now] };
    }
    case "seek": case "seek_to": case "back_ambiguous": {
      let direction = sl.direction;
      let seconds = sl.seconds ?? 10;
      if (cl.intent === "back_ambiguous") {
        // «رجع أ»: ملف محذوف → استرجاع؛ وإلا إن كان له علاقة بمدة → رجوع زمني
        const q = sl.query ?? "";
        const t = trashed();
        if (q) {
          const hits = searchFiles(q, { pool: t });
          push(`فحص المحذوفات لعبارة «${q}»: ${hits.length} نتيجة`, hits.length ? "ok" : "warn");
          if (hits.length) return doRestore(hits.map((h) => h.item), q, style);
          if (sl.seconds === undefined) {
            const inLib = searchFiles(q);
            if (inLib.length && inLib[0].score >= 0.7) return playItems([inLib[0].item], style);
            return { text: say("none", style, { q }) };
          }
        }
        direction = "back";
      }
      if (!P.activeMediaId && !P.activeVideoId) return { text: say("nothing_playing", style) };
      if (cl.intent === "seek_to") {
        s.requestSeek(sl.seconds ?? 0);
        return { text: say("seek_to", style, { s: formatDuration(sl.seconds ?? 0) }, true) };
      }
      const delta = direction === "back" ? -seconds : seconds;
      s.requestSeek(Math.max(0, s.liveTimeSec + delta));
      return { text: say(direction === "back" ? "seek_back" : "seek_fwd", style, { s: fmtSecs(seconds, style) }, true) };
    }

    case "volume_set": case "volume_delta": {
      let v = P.volume;
      if (cl.intent === "volume_set") v = (sl.percent ?? 50) / 100;
      else v = Math.max(0, Math.min(1, v + (sl.direction === "down" ? -1 : 1) * ((sl.percent ?? 10) / 100)));
      s.updatePlayback({ volume: v, isMuted: v === 0 }, true);
      return { text: say("volume", style, { p: Math.round(v * 100) }, true) };
    }
    case "mute": s.updatePlayback({ isMuted: true }, true); return { text: say("mute", style) };
    case "unmute": s.updatePlayback({ isMuted: false, volume: P.volume === 0 ? 0.6 : P.volume }, true); return { text: say("unmute", style) };
    case "speed": {
      let x = P.playbackRate;
      if (typeof sl.value === "number") x = sl.value;
      else if (sl.value === "slower") x = Math.max(0.25, +(x - 0.25).toFixed(2));
      else if (sl.value === "faster") x = Math.min(4, +(x + 0.25).toFixed(2));
      else return { text: tr(`السرعة الحالية ${x}x — قولي مثلاً «السرعة 1.5».`, `Current speed is ${x}x — say e.g. “speed 1.5”.`) };
      s.updatePlayback({ playbackRate: x }, true);
      return { text: say("speed", style, { x }, true) };
    }
    case "repeat": {
      const target = sl.mode === "toggle" ? (P.repeatMode === "off" ? "one" : P.repeatMode === "one" ? "all" : "off") : (sl.mode as "off" | "one" | "all");
      s.updatePlayback({ repeatMode: target }, true);
      return { text: say(target === "one" ? "repeat_one" : target === "all" ? "repeat_all" : "repeat_off", style, {}, true) };
    }
    case "shuffle": {
      const on = sl.mode !== "off";
      s.updatePlayback({ shuffle: on }, true);
      return { text: say(on ? "shuffle_on" : "shuffle_off", style, {}, true) };
    }
    case "timer_set": {
      if (sl.mode === "end_of_track") {
        s.setSleepTimer("end_of_track");
        return { text: say("timer_eot", style) };
      }
      if (!sl.seconds) return { text: tr("بعد قد إيه تحب أقفل التشغيل؟ مثلاً «اقفل بعد 20 دقيقة».", "After how long? e.g. “stop after 20 minutes”.") };
      s.setSleepTimer("duration", Math.max(1, Math.round(sl.seconds / 60)));
      return { text: say("timer_set", style, { s: fmtSecs(Math.max(60, sl.seconds), style) }, true) };
    }
    case "timer_cancel": s.setSleepTimer("none"); return { text: say("timer_cancel", style) };
    case "eq": {
      s.updatePlayback({ eqEnabled: true });
      if (sl.mode) s.applyEqPreset(sl.mode === "bass" ? "bass" : sl.mode);
      else if (sl.percent !== undefined) s.updatePlayback({ bassBoost: Math.min(100, sl.percent) }, true);
      return { text: tr("ضبطت المعادل.", "Equalizer adjusted.") };
    }
    case "video_op": {
      if (sl.mode === "brightness") s.updatePlayback({ brightness: Math.max(20, Math.min(200, sl.percent ?? 100)) }, true);
      else if (sl.mode === "rotate") s.updatePlayback({ videoRotation: (P.videoRotation + 90) % 360 }, true);
      else if (sl.mode === "pip") s.toggleWindow("mini-video", tr("المشغل العائم", "Floating Player"));
      else if (sl.mode === "subtitles") return { text: tr("الترجمة تتحمّل من قائمة المشغل (أيقونة CC) — ارفع ملف SRT/VTT.", "Subtitles load from the player's CC menu — upload an SRT/VTT.") };
      return { text: tr("تمام، اتنفذ في الفيديو.", "Done on the video.") };
    }

    case "search": {
      const q = sl.query ?? "";
      if (!q) return { text: tr("عايز تدور على إيه؟", "What should I search for?") };
      const res = searchFiles(q);
      s.setSearchQuery(q);
      if (!res.length) return { text: say("none", style, { q }) };
      remember(res.slice(0, 6).map((r) => r.item));
      return { text: tr(`لقيت ${res.length} نتيجة لـ «${q}»:`, `Found ${res.length} results for “${q}”:`), cards: res.slice(0, 6).map((r) => card(r.item)), files: res.slice(0, 6).map((r) => r.item) };
    }

    case "fav_add": case "fav_remove": {
      const items = sl.pronoun || !sl.query ? referenced(sl) : searchFiles(sl.query).slice(0, 3).map((r) => r.item);
      if (!items.length) return { text: sl.query ? say("none", style, { q: sl.query }) : tr("أضيف إيه للمفضلة؟ اذكر الاسم أو شغّل الملف أولاً.", "Which file? Name it or play it first.") };
      if (cl.intent === "fav_add" && sl.query && !sl.pronoun) {
        const f = searchFiles(sl.query);
        const near = f.filter((x) => x.score >= f[0].score - 0.06);
        if (near.length > 1 && f[0].score < 0.995) return choiceReply(sl.query, near.map((x) => x.item), style, async (m) => { await s.toggleFavorite(m); return { text: say("fav_add", style, { t: m.title }, true) }; });
      }
      const want = cl.intent === "fav_add";
      for (const m of items.slice(0, 1)) {
        if (m.isFavorite !== want) await s.toggleFavorite(m);
      }
      const check = S().media.find((m) => m.id === items[0].id);
      if (check && check.isFavorite !== want) return { text: say("error", style) };
      remember([items[0]]);
      return { text: say(want ? "fav_add" : "fav_remove", style, { t: items[0].title }, true) };
    }

    case "pl_create": {
      const name = (sl.name ?? "").trim();
      if (!name) return { text: tr("اسم القائمة إيه؟ قولي «اعمل قائمة اسمها …».", "What should the playlist be called?") };
      if (s.playlists.some((p) => !p.isSmart && norm(p.name) === norm(name))) {
        push("تعارض: يوجد قائمة بنفس الاسم", "warn");
      }
      await s.createPlaylist(name);
      const pl = S().playlists.filter((p) => norm(p.name) === norm(name)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!pl) return { text: say("error", style) };
      ctx.lastPlaylistId = pl.id;
      push(`تم إنشاء القائمة والتحقق منها: ${pl.name}`);
      ctx.undo.push({ token: rid("u"), label: tr(`إنشاء قائمة «${pl.name}»`, `creating “${pl.name}”`), run: async () => { await S().deletePlaylist(pl.id); } });
      let extra = "";
      if (sl.items?.length || sl.order?.length) {
        const r = await addItemsToPlaylist(pl.id, sl.items ?? [], sl.order ?? [], style, push);
        extra = "\n" + r.text;
        return { text: say("pl_create", style, { n: pl.name }, true) + extra, cards: r.cards, choices: r.choices, files: r.files, suggestions: r.suggestions };
      }
      return { text: say("pl_create", style, { n: pl.name }, true), suggestions: tr("ضيف فيها فيروز|شغل القائمة دي", "Add Fairuz to it|Play this playlist").split("|") };
    }
    case "pl_add": {
      const plName = sl.target;
      const pl = plName ? s.playlists.filter((p) => !p.isSmart).map((p) => ({ p, sc: similarity(plName, p.name) })).sort((a, b) => b.sc - a.sc)[0]?.p : s.playlists.find((p) => p.id === ctx.lastPlaylistId);
      if (!pl || pl.isSmart) return { text: tr("أضيف لأنهي قائمة؟ اذكر اسمها أو أنشئ واحدة أولاً.", "Which playlist? Name it or create one first.") };
      ctx.lastPlaylistId = pl.id;
      if (sl.pronoun && (!sl.items || !sl.items.join(" ").trim())) {
        const refd = referenced(sl);
        if (!refd.length) return { text: tr("أضيف إيه؟ شغّل الملف أو اذكر اسمه.", "Add what? Play the file or name it.") };
        return addItemsToPlaylist(pl.id, [], [], style, push, refd);
      }
      return addItemsToPlaylist(pl.id, sl.items ?? [], sl.order ?? [], style, push);
    }
    case "pl_remove": {
      const pl = s.playlists.find((p) => p.id === ctx.lastPlaylistId && !p.isSmart) ?? s.playlists.filter((p) => !p.isSmart && p.itemIds.includes(currentItem()?.id ?? ""))[0];
      const target = sl.pronoun || !sl.query ? referenced(sl)[0] : searchFiles(sl.query, { pool: pl ? pl.itemIds.map((id) => s.media.find((m) => m.id === id)).filter((m): m is MediaFileItem => !!m) : lib })[0]?.item;
      const plr = pl ?? s.playlists.filter((p) => !p.isSmart && target && p.itemIds.includes(target.id))[0];
      if (!plr || !target) return { text: tr("مش عارف أشيل إيه من أنهي قائمة — اذكر الاسمين.", "I can't tell what to remove from which playlist.") };
      if (!plr.itemIds.includes(target.id)) return { text: tr(`«${target.title}» مش موجودة في قائمة «${plr.name}».`, `“${target.title}” isn't in “${plr.name}”.`) };
      await s.removeFromPlaylist(plr.id, target.id);
      const ok = !S().playlists.find((p) => p.id === plr.id)?.itemIds.includes(target.id);
      if (!ok) return { text: say("error", style) };
      ctx.undo.push({ token: rid("u"), label: tr(`إزالة «${target.title}» من «${plr.name}»`, `removing “${target.title}” from “${plr.name}”`), run: async () => { await S().addToPlaylist(plr.id, target.id); } });
      return { text: say("pl_remove", style, { t: target.title, n: plr.name }, true), undo: { label: tr("تراجع", "Undo"), token: "undo" } };
    }
    case "pl_play": {
      const q = sl.query ?? "";
      const pls = s.playlists;
      const pl = (sl.pronoun || !q) ? pls.find((p) => p.id === ctx.lastPlaylistId) ?? pls[0] : pls.map((p) => ({ p, sc: similarity(q, p.name) })).sort((a, b) => b.sc - a.sc)[0]?.p;
      if (!pl || (q && similarity(q, pl.name) < 0.5 && !sl.pronoun)) return { text: say("none", style, { q: q || "…" }) };
      const items = pl.itemIds.map((id) => s.media.find((m) => m.id === id)).filter((m): m is MediaFileItem => !!m);
      if (!items.length) return { text: tr(`قائمة «${pl.name}» فاضية.`, `Playlist “${pl.name}” is empty.`) };
      ctx.lastPlaylistId = pl.id;
      const r = await playItems(items, style);
      return { ...r, text: say("pl_play", style, { n: pl.name, c: items.length }, true) };
    }
    case "pl_delete": {
      const q = sl.query ?? "";
      const pl = sl.pronoun || !q ? s.playlists.find((p) => p.id === ctx.lastPlaylistId) : s.playlists.filter((p) => !p.isSmart).map((p) => ({ p, sc: similarity(q, p.name) })).sort((a, b) => b.sc - a.sc)[0]?.p;
      if (!pl || pl.isSmart) return { text: say("none", style, { q: q || "…" }) };
      ctx.pending = { kind: "confirm", label: "delete_pl", created: Date.now(), run: async () => { await S().deletePlaylist(pl.id); return { text: say("pl_delete", style, { n: pl.name }, true) }; } };
      return { text: tr(`تحب أمسح قائمة «${pl.name}» فعلاً؟ (الملفات اللي جواها مش هتتمسح)`, `Delete playlist “${pl.name}”? (its files stay)`), suggestions: tr("أيوه|لا", "Yes|No").split("|") };
    }
    case "pl_rename": {
      const pl = sl.pronoun || !sl.query ? s.playlists.find((p) => p.id === ctx.lastPlaylistId) : s.playlists.filter((p) => !p.isSmart).map((p) => ({ p, sc: similarity(sl.query!, p.name) })).sort((a, b) => b.sc - a.sc)[0]?.p;
      if (!pl || !sl.target) return { text: tr("قولي اسم القائمة والاسم الجديد.", "Tell me the playlist and its new name.") };
      await s.renamePlaylist(pl.id, sl.target);
      return { text: say("pl_rename", style, { n: sl.target }, true) };
    }
    case "pl_reorder": {
      const pl = s.playlists.find((p) => p.id === ctx.lastPlaylistId && !p.isSmart);
      if (!pl) return { text: tr("أرتب أنهي قائمة؟ افتحها أو اذكرها الأول.", "Which playlist should I reorder?") };
      const wanted = (sl.order ?? []).map((q) => searchFiles(q, { pool: pl.itemIds.map((id) => s.media.find((m) => m.id === id)).filter((m): m is MediaFileItem => !!m) })[0]?.item).filter((m): m is MediaFileItem => !!m);
      if (!wanted.length) return { text: tr("حدد الملفات بالأسماء: مثلاً «خلي X الأول وبعدها Y».", "Name the files: e.g. “put X first, then Y”.") };
      const rest = pl.itemIds.filter((id) => !wanted.some((w) => w.id === id));
      const prev = [...pl.itemIds];
      await fetch(`/api/playlists/${encodeURIComponent(pl.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reorderIds: [...wanted.map((w) => w.id), ...rest] }) });
      await S().loadLibrary(true);
      ctx.undo.push({ token: rid("u"), label: tr("إعادة ترتيب القائمة", "reordering the playlist"), run: async () => { await fetch(`/api/playlists/${encodeURIComponent(pl.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reorderIds: prev }) }); await S().loadLibrary(true); } });
      return { text: say("pl_reorder", style, {}, true) };
    }

    case "rename_file": case "set_artist": case "set_album": {
      const field = cl.intent === "rename_file" ? "title" : cl.intent === "set_artist" ? "artist" : "album";
      const target = (sl.target ?? "").trim();
      if (!target) return { text: tr("إيه الاسم الجديد؟", "What's the new value?") };
      let items: MediaFileItem[] = [];
      if (sl.query && !sl.pronoun) {
        const f = searchFiles(sl.query);
        const near = f.filter((x) => f.length && x.score >= f[0].score - 0.06 && x.score > 0.6);
        if (near.length > 1 && f[0].score < 0.995) {
          return choiceReply(sl.query, near.map((x) => x.item), style, (m) => renameOne(m, field, target, style));
        }
        items = f[0] && f[0].score >= 0.6 ? [f[0].item] : [];
        if (!items.length) return { text: say("none", style, { q: sl.query }) };
      } else items = referenced(sl).slice(0, 1);
      if (!items.length) return { text: tr("أعدّل أنهي ملف؟ شغّله أو اذكر اسمه.", "Which file? Play it or name it.") };
      return renameOne(items[0], field, target, style);
    }
    case "set_cover": {
      const q = sl.query ?? "";
      const items = !q || sl.pronoun ? referenced(sl).slice(0, 1) : searchFiles(q).slice(0, 1).map((r) => r.item);
      const item = items[0] ?? currentItem();
      if (!item) return { text: tr("أحط الغلاف على أنهي ملف؟", "Which file gets the cover?") };
      if (attach) return applyCover(item, attach, style);
      ctx.pending = { kind: "cover", targetId: item.id, created: Date.now() };
      remember([item]);
      return { text: say("need_cover", style, { t: item.title }), cards: [card(item)] };
    }

    case "delete_file": {
      const q = sl.query ?? "";
      let items = !q || sl.pronoun ? referenced(sl).slice(0, 1) : [];
      if (q && !sl.pronoun) {
        const f = searchFiles(q);
        const near = f.filter((x) => f.length && x.score >= f[0].score - 0.06 && x.score > 0.6);
        if (near.length > 1 && f[0].score < 0.995) return choiceReply(q, near.map((x) => x.item), style, (m) => trashOne(m, style));
        items = f[0] && f[0].score >= 0.6 ? [f[0].item] : [];
        if (!items.length) return { text: say("none", style, { q }) };
      }
      if (!items.length) return { text: tr("أمسح أنهي ملف؟", "Delete which file?") };
      if (sl.mode === "forever") {
        const it = items[0];
        ctx.pending = { kind: "confirm", label: "forever", created: Date.now(), run: async () => { await S().deleteMedia(it.id, true); return { text: tr(`حذفت «${it.title}» نهائياً.`, `Permanently deleted “${it.title}”.`) }; } };
        return { text: tr(`تأكيد: حذف «${it.title}» نهائياً لا يمكن التراجع عنه. أكمل؟`, `Permanently delete “${it.title}”? This can't be undone.`), suggestions: tr("أيوه|لا", "Yes|No").split("|"), cards: [card(it)] };
      }
      return trashOne(items[0], style);
    }
    case "restore": return doRestore(trashed(), sl.query ?? "", style);
    case "restore_last": {
      const t = trashed()[0];
      if (!t) return { text: tr("سلة المحذوفات فاضية — مفيش حاجة أرجعها.", "Trash is empty — nothing to restore.") };
      return doRestore([t], "", style);
    }

    case "folder_create": {
      const name = (sl.name ?? "").trim();
      if (!name) return { text: tr("اسم المجلد إيه؟", "What's the folder name?") };
      await s.createFolder(name);
      const ok = S().folders.some((f) => norm(f.name) === norm(name));
      if (!ok) return { text: say("error", style) };
      return { text: say("folder", style, { n: name }, true) };
    }
    case "move_to_folder": {
      const fname = sl.target ?? "";
      const folder = S().folders.map((f) => ({ f, sc: similarity(fname, f.name) })).sort((a, b) => b.sc - a.sc)[0];
      if (!folder || folder.sc < 0.55) return { text: say("none", style, { q: fname || "المجلد" }) };
      const items = sl.pronoun || !sl.query ? referenced(sl) : (sl.items?.length ? sl.items : [sl.query]).map((q) => searchFiles(q)[0]?.item).filter((m): m is MediaFileItem => !!m);
      if (!items.length) return { text: tr("أنقل أنهي ملفات؟", "Which files should I move?") };
      const prev = items.map((m) => ({ id: m.id, folderId: m.folderId }));
      for (const m of items) await s.updateMedia(m.id, { folderId: folder.f.id });
      const moved = S().media.filter((m) => items.some((i) => i.id === m.id) && m.folderId === folder.f.id).length;
      if (!moved) return { text: say("error", style) };
      ctx.undo.push({ token: rid("u"), label: tr("نقل الملفات", "moving the files"), run: async () => { for (const p of prev) await S().updateMedia(p.id, { folderId: p.folderId }); } });
      return { text: say("move", style, { c: tr(`${moved} ملف`, `${moved} file(s)`), n: folder.f.name }, true), undo: { label: tr("تراجع", "Undo"), token: "undo" } };
    }

    case "theme": {
      const q = sl.query ?? "";
      if (!q) return { text: tr(`الثيمات المتاحة: ${THEMES.map((t) => t.ar).join("، ")}. قولي «غير الثيم لـ …».`, `Themes: ${THEMES.map((t) => t.en).join(", ")}.`), suggestions: THEMES.slice(0, 4).map((t) => (style === "en" ? `Theme ${t.en}` : `غير الثيم لـ ${t.ar}`)) };
      const best = THEMES.map((t) => ({ t, sc: Math.max(similarity(q, t.ar), similarity(q, t.en), similarity(q, t.id)) })).sort((a, b) => b.sc - a.sc)[0];
      const alias: Record<string, string> = { ملكي: "royal", فاخر: "royal", سينمائي: "noir", زجاجي: "glass", فاتح: "paper", ورقي: "paper", مستقبلي: "cyber", بسيط: "mono", طرفيه: "terminal", اسطوانه: "vinyl", اسطوانات: "vinyl", قديم: "terminal", اساسي: "obsidian", اصلي: "obsidian", داكن: "obsidian" };
      const key = tokenize(norm(q)).map((w) => alias[w]).find(Boolean);
      const theme = key ? THEMES.find((t) => t.id === key)! : best.sc >= 0.5 ? best.t : null;
      if (!theme) return { text: say("none", style, { q }) };
      const prev = usePrefs.getState().theme;
      usePrefs.getState().set({ theme: theme.id });
      ctx.undo.push({ token: rid("u"), label: tr("تغيير الثيم", "theme change"), run: async () => usePrefs.getState().set({ theme: prev }) });
      return { text: say("theme", style, { n: style === "en" ? theme.en : theme.ar }, true) };
    }
    case "palette": {
      const q = sl.query ?? "";
      const best = PALETTES.map((p) => ({ p, sc: Math.max(similarity(q, p.ar), similarity(q, p.en)) })).sort((a, b) => b.sc - a.sc)[0];
      const alias: Record<string, string> = { احمر: "crimson", ازرق: "sky", اخضر: "emerald", بنفسجي: "violet", برتقالي: "orange", اصفر: "amber", وردي: "rose", ذهبي: "gold", red: "crimson", blue: "sky", green: "emerald", purple: "violet", pink: "rose", yellow: "amber", cyan: "teal" };
      const key = tokenize(norm(q)).map((w) => alias[w]).find(Boolean);
      const pal = key ? PALETTES.find((p) => p.id === key) : best && best.sc >= 0.55 ? best.p : null;
      if (!pal) return { text: tr(`مجموعات الألوان: ${PALETTES.map((p) => p.ar).join("، ")}.`, `Palettes: ${PALETTES.map((p) => p.en).join(", ")}.`) };
      const prev = usePrefs.getState().palette;
      usePrefs.getState().set({ palette: pal.id, customMix: null, dynamicPalette: false });
      ctx.undo.push({ token: rid("u"), label: tr("تغيير الألوان", "palette change"), run: async () => usePrefs.getState().set({ palette: prev }) });
      return { text: say("palette", style, { n: style === "en" ? pal.en : pal.ar }, true) };
    }
    case "language": {
      s.updatePlayback({ language: sl.value === "en" ? "en" : "ar" }, true);
      return { text: say("lang", sl.value === "en" ? "en" : "ar") };
    }

    case "explain": return explain(sl.query ?? cl.norm, style);

    case "unknown": {
      const q = sl.query ?? cl.norm;
      if (q && lib.length) {
        const found = searchFiles(q);
        if (found.length && found[0].score >= 0.72) {
          ctx.pending = { kind: "choice", options: found.slice(0, 4).map((f) => f.item), apply: (m) => playItems([m], style), msgId: rid("ai"), created: Date.now() };
          remember(found.slice(0, 4).map((f) => f.item));
          return { text: tr(`تقصد تشغّل «${found[0].item.title}»؟`, `Do you want me to play “${found[0].item.title}”?`), choices: { prompt: "", options: found.slice(0, 4).map((f) => ({ id: f.item.id, card: card(f.item) })) }, suggestions: tr("أيوه|لا", "Yes|No").split("|") };
        }
      }
      return { text: say("unknown", style), suggestions: tr("شغل أي أغنية|مساعدة|كام ملف عندي؟", "Play any song|Help|How many files?").split("|") };
    }
    default:
      return { text: say("unknown", style) };
  }
}

async function renameOne(m: MediaFileItem, field: "title" | "artist" | "album", value: string, style: Style): Promise<Reply> {
  const old = m[field];
  const updated = await S().updateMedia(m.id, { [field]: value });
  const check = S().media.find((x) => x.id === m.id);
  if (!updated || !check || check[field] !== (field === "title" ? value.replace(/[<>:"/\\|?*]/g, "_") : value.trim())) return { text: say("error", style) };
  remember([check]);
  ctx.undo.push({ token: rid("u"), label: style === "en" ? `renaming “${old}”` : `تعديل «${old}»`, run: async () => { await S().updateMedia(m.id, { [field]: old }); } });
  const key = field === "title" ? "rename" : field;
  return { text: say(key, style, { o: old, n: value, t: check.title }, true), cards: [card(check)], files: [check], undo: { label: style === "en" ? "Undo" : "تراجع", token: "undo" } };
}

async function trashOne(m: MediaFileItem, style: Style): Promise<Reply> {
  await S().deleteMedia(m.id, false);
  const check = S().media.find((x) => x.id === m.id);
  if (!check?.isTrashed) return { text: say("error", style) };
  ctx.undo.push({ token: rid("u"), label: style === "en" ? `deleting “${m.title}”` : `حذف «${m.title}»`, run: async () => { await S().restoreMedia(m.id); } });
  ctx.lastFileIds = [m.id];
  return { text: say("delete", style, { t: m.title }, true), cards: [card(m, "🗑")], files: [m], undo: { label: style === "en" ? "Restore" : "استرجاع", token: "undo" } };
}

async function doRestore(pool: MediaFileItem[], q: string, style: Style): Promise<Reply> {
  const tr = (ar: string, en: string) => (style === "en" ? en : ar);
  if (!pool.length) return { text: tr("سلة المحذوفات فاضية.", "Trash is empty.") };
  let target: MediaFileItem[] = [];
  if (q) {
    const f = searchFiles(q, { pool });
    if (!f.length) return { text: tr(`مفيش «${q}» في المحذوفات.`, `“${q}” isn't in Trash.`), cards: pool.slice(0, 3).map((m) => card(m, "🗑")) };
    const near = f.filter((x) => x.score >= f[0].score - 0.06);
    if (near.length > 1 && f[0].score < 0.995) return choiceReply(q, near.map((x) => x.item), style, (m) => doRestore([m], "", style));
    target = [f[0].item];
  } else target = [pool[0]];
  const m = target[0];
  await S().restoreMedia(m.id);
  const check = S().media.find((x) => x.id === m.id);
  if (!check || check.isTrashed) return { text: say("error", style) };
  remember([check]);
  return { text: say("restore", style, { t: m.title }, true), cards: [card(check, "↩")], files: [check] };
}

async function applyCover(item: MediaFileItem, url: string, style: Style): Promise<Reply> {
  const before = item.coverUrl;
  const updated = await S().updateMedia(item.id, { coverUrl: url });
  const check = S().media.find((x) => x.id === item.id);
  if (!updated || !check?.coverUrl) return { text: say("error", style) };
  ctx.undo.push({ token: rid("u"), label: style === "en" ? "cover change" : "تغيير الغلاف", run: async () => { await S().updateMedia(item.id, { coverUrl: before }); } });
  remember([check]);
  return { text: say("cover", style, { t: item.title }, true), cards: [card(check)], files: [check] };
}

async function addItemsToPlaylist(plId: string, items: string[], alt: string[], style: Style, push: (l: string, s?: Step["status"]) => void, direct?: MediaFileItem[]): Promise<Reply> {
  const s = S();
  const pl = s.playlists.find((p) => p.id === plId)!;
  const tr = (ar: string, en: string) => (style === "en" ? en : ar);
  let toAdd: MediaFileItem[] = direct ?? [];
  const unresolved: string[] = [];
  if (!direct) {
    const terms = alt.length > items.length ? alt : items;
    for (const term of terms) {
      const f = searchFiles(term);
      if (!f.length) { unresolved.push(term); continue; }
      if (f[0].via === "artist" || f[0].via === "album") {
        const key = f[0].via === "artist" ? f[0].item.artist : f[0].item.album;
        toAdd.push(...f.filter((x) => x.via === f[0].via && similarity(key, f[0].via === "artist" ? x.item.artist : x.item.album) > 0.9).map((x) => x.item));
      } else {
        const near = f.filter((x) => x.score >= f[0].score - 0.06 && x.score > 0.6);
        if (near.length > 1 && f[0].score < 0.995) {
          const rest = terms.slice(terms.indexOf(term) + 1);
          return choiceReply(term, near.map((x) => x.item), style, async (m) => {
            const r = await addItemsToPlaylist(plId, [], [], style, push, [...toAdd, m]);
            if (rest.length) { const r2 = await addItemsToPlaylist(plId, rest, [], style, push); return { ...r2, text: r.text + "\n" + r2.text }; }
            return r;
          });
        }
        toAdd.push(f[0].item);
      }
    }
  }
  const uniq = Array.from(new Map(toAdd.map((m) => [m.id, m])).values()).filter((m) => !pl.itemIds.includes(m.id));
  push(`إضافة ${uniq.length} ملف إلى «${pl.name}»`, uniq.length ? "ok" : "warn");
  if (uniq.length) {
    await fetch(`/api/playlists/${encodeURIComponent(plId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reorderIds: [...pl.itemIds, ...uniq.map((m) => m.id)] }) });
    await S().loadLibrary(true);
  }
  const after = S().playlists.find((p) => p.id === plId);
  const confirmed = uniq.filter((m) => after?.itemIds.includes(m.id));
  remember(confirmed);
  if (uniq.length && confirmed.length !== uniq.length) return { text: say("error", style) };
  if (confirmed.length) ctx.undo.push({ token: rid("u"), label: tr(`إضافة ملفات إلى «${pl.name}»`, `adding to “${pl.name}”`), run: async () => { const cur = S().playlists.find((p) => p.id === plId); if (!cur) return; await fetch(`/api/playlists/${encodeURIComponent(plId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reorderIds: cur.itemIds.filter((i) => !confirmed.some((c) => c.id === i)) }) }); await S().loadLibrary(true); } });
  const parts: string[] = [];
  if (confirmed.length) parts.push(say("pl_add", style, { c: tr(`${confirmed.length} ملف`, `${confirmed.length} file(s)`), n: pl.name }, true));
  else if (!unresolved.length) parts.push(tr("الملفات دي موجودة في القائمة بالفعل.", "Those are already in the playlist."));
  if (unresolved.length) parts.push(tr(`مقدرتش ألاقي: ${unresolved.map((u) => `«${u}»`).join("، ")}.`, `Couldn't find: ${unresolved.join(", ")}.`));
  return { text: parts.join(" "), cards: confirmed.slice(0, 6).map((m) => card(m)), files: confirmed, undo: confirmed.length ? { label: tr("تراجع", "Undo"), token: "undo" } : null };
}

const KB: Array<{ k: string; ar: string; en: string }> = [
  { k: "opfs opfs تخزين opfs ما هو", ar: "OPFS هو نظام ملفات خاص بالمتصفح (Origin Private File System): سريع وآمن لتخزين نسخة من الملفات داخل التطبيق، ويدعم الكتابة المتدفقة للملفات الكبيرة.", en: "OPFS is the browser's private, fast file system — good for storing app copies of big files with streaming writes." },
  { k: "indexeddb انديكسد قاعدة البيانات الفرق بين", ar: "IndexedDB قاعدة بيانات داخل المتصفح؛ أخزّن فيها الملفات على شكل أجزاء 8MB مع بياناتك (المكتبة، القوائم، الصلاحيات). تعمل في كل المتصفحات تقريباً، بينما OPFS أسرع للملفات الضخمة.", en: "IndexedDB is the in-browser database; I store files in 8MB chunks plus your library data. OPFS is faster for huge files." },
  { k: "ربط مجلد بدون نسخ مباشر صلاحيه handles", ar: "«ربط مجلد/ملف» يفتح ملفاتك من مكانها بدون نسخ عبر File System Access API، ويحفظ الصلاحية في IndexedDB. لو سُحبت الصلاحية تختفي ملفاتها تلقائياً من التطبيق (دون حذف بياناتها) وتعود عند تجديدها. يعمل على Chrome/Edge.", en: "Linking opens files in place (no copy) via the File System Access API, storing permission handles in IndexedDB. If permission is revoked those files hide automatically and return when renewed. Chrome/Edge only." },
  { k: "offline اوفلاين بدون انترنت pwa تثبيت", ar: "التطبيق يعمل بدون إنترنت: نسخة الموقع تستخدم Service Worker وPWA، ونسخة «USE PLAYER.html» تعمل مباشرة من الملف. كل البيانات محلية على جهازك.", en: "The app works offline: the hosted copy is a PWA with a Service Worker, and 'USE PLAYER.html' runs straight from the file. All data stays on your device." },
  { k: "ايماءات gestures سحب الفيديو", ar: "إيماءات الفيديو: سحب أفقي للتقديم/التأخير، سحب رأسي يمين للصوت ويسار للسطوع، ضغطتان يمين/يسار ±10ث (وتتراكم)، سحب لأعلى/أسفل بالمنتصف لإظهار/إخفاء شريط الفيديوهات. الصوت يؤثر على الفيديو فقط.", en: "Video gestures: horizontal drag to seek, right vertical drag for volume, left for brightness, double-tap sides for ±10s (stacking), vertical drag in the middle to show/hide the video strip." },
  { k: "ثيم ثيمات مظهر الالوان تخصيص", ar: "من الإعدادات ← المظهر تجد 10 ثيمات هيكلية مختلفة فعلاً، 18 مجموعة ألوان، قوالب مشغل الموسيقى (Haze بـ4 سكنات) وأشكال مشغل الفيديو (30 قالباً)، وكل خيار له معاينة حقيقية.", en: "Settings → Appearance has 10 structural themes, 18 palettes, music player templates and 30 video skins, each with a real preview." },
  { k: "thinking تفكير وضع", ar: "وضع Thinking يحلل الطلبات المعقدة فعلياً: الهدف، السياق، العناصر المقصودة، الغموض، الصلاحيات، ثم التنفيذ والتحقق من النتيجة، ويعرض لك المراحل.", en: "Thinking mode analyzes complex requests for real: goal, context, targets, ambiguity, permissions, then executes and verifies, showing each stage." },
  { k: "استيراد اضافه ملفات نسخ", ar: "الاستيراد من زر «استيراد»: اختر الوجهة (IndexedDB أو OPFS أو ربط مباشر بدون نسخ) وستظهر نافذة تقدم حقيقية بالنسبة والحجم والسرعة والوقت المتبقي مع إيقاف/إلغاء/إعادة محاولة.", en: "Use Import: choose IndexedDB, OPFS or direct link; a real progress window shows %, bytes, speed, ETA, with pause/cancel/retry." },
  { k: "ocr استخراج نص صور pdf", ar: "قارئ PDF يعرض طبقة النص الأصلية للمستند (قابلة للتحديد والنسخ والبحث) مع إعادة رسم بالدقة المناسبة عند التكبير.", en: "The PDF reader renders the document's original text layer (selectable, searchable) and re-renders at the right resolution when zooming." },
];

function explain(q: string, style: Style): Reply {
  const best = KB.map((e) => ({ e, sc: similarity(q, e.k) })).sort((a, b) => b.sc - a.sc)[0];
  const words = tokenize(norm(q));
  const hit = KB.find((e) => words.some((w) => w.length > 2 && norm(e.k).split(" ").some((k) => k === w || (k.length > 3 && w.length > 3 && (k.startsWith(w) || w.startsWith(k))))));
  const pick = hit ?? (best && best.sc > 0.25 ? best.e : null);
  if (!pick) return { text: style === "en" ? "Ask me about OPFS, IndexedDB, linking folders, offline mode, gestures, themes, importing or Thinking mode." : "اسألني عن: OPFS، IndexedDB، ربط المجلدات، العمل بدون إنترنت، الإيماءات، الثيمات، الاستيراد أو وضع Thinking." };
  return { text: style === "en" ? pick.en : pick.ar };
}

/* ───────────────────────── نقطة الدخول ───────────────────────── */

async function persist(...msgs: AiMessageRecord[]) {
  try {
    await idbPutMany(STORES.aiMessages, msgs);
    const all = await idbGetAll<AiMessageRecord>(STORES.aiMessages);
    if (all.length > 300) await idbDeleteMany(STORES.aiMessages, all.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, all.length - 300).map((m) => m.id));
  } catch { /* ignore */ }
}

function toMatched(files: MediaFileItem[] | undefined) {
  return (files ?? []).slice(0, 8).map((f) => ({ id: f.id, title: f.title, category: f.category, artist: f.artist, coverUrl: f.coverUrl }));
}

export async function runAiTurn(text: string, attachedUrl: string | null, onSteps?: StepFn): Promise<AiTurn> {
  const t0 = performance.now();
  ctx.turn++;
  const think = S().aiThinking;
  const steps: Step[] = [];
  const push = (label: string, status: Step["status"] = "ok") => {
    if (!think) return;
    steps.push({ label, status });
    onSteps?.([...steps]);
  };
  const isAr = S().playback.language === "ar";
  const analysis = analyze(text || "");
  const style: Style = text.trim() ? analysis.dialect : isAr ? "eg" : "en";
  const userMsg: AiMessageRecord = {
    id: rid("u"), role: "user", content: text || (isAr ? "📎 صورة مرفقة" : "📎 Image attached"), intent: null, confidence: null, matchedPattern: null,
    typoCorrected: null, latencyMs: null, actions: [], createdAt: new Date().toISOString(),
  };
  if (attachedUrl) userMsg.cards = [{ id: "att", title: isAr ? "صورة مرفقة" : "Attached image", coverUrl: attachedUrl }];

  let reply: Reply;
  const actions: AiClientAction[] = [];
  const allFiles: MediaFileItem[] = [];
  try {
    push(think ? "تحليل الهدف من الطلب" : "");
    steps.length = think ? steps.length : 0;
    // 1) صورة فقط → تكملة مهمة معلقة
    if (!text.trim() && attachedUrl) {
      if (ctx.pending?.kind === "cover") {
        push("فهمت أن الصورة هي الغلاف المطلوب (من سياق المحادثة)");
        const target = S().media.find((m) => m.id === ctx.pending!.targetId);
        ctx.pending = null;
        reply = target ? await applyCover(target, attachedUrl, style) : { text: say("error", style) };
      } else {
        const cur = currentItem();
        ctx.pending = cur ? { kind: "cover", targetId: cur.id, created: Date.now() } : null;
        reply = {
          text: isAr ? `استلمت الصورة. تحب أحطها غلاف ${cur ? `«${cur.title}»` : "لأي ملف"}؟ ولا خلفية للتطبيق؟` : `Got the image. Use it as ${cur ? `“${cur.title}”'s` : "a"} cover?`,
          suggestions: isAr ? ["أيوه حطها غلاف", "لا"] : ["Yes, use as cover", "No"],
        };
        if (cur) ctx.pending = { kind: "confirm", label: "cover", created: Date.now(), run: async () => applyCover(cur, attachedUrl, style) };
      }
    } else {
      push(`قراءة السياق: ${ctx.pending ? "توجد مهمة معلقة (" + ctx.pending.kind + ")" : "لا مهام معلقة"}`);
      const clauses = analysis.clauses;
      push(`تقسيم الطلب إلى ${clauses.length} عملية`, "ok");
      const replies: Reply[] = [];
      for (let i = 0; i < clauses.length; i++) {
        const cl = clauses[i];
        push(`العملية ${i + 1}: ${cl.intent} (ثقة ${Math.round(cl.confidence * 100)}%)`);
        if (think && cl.confidence < 0.6 && cl.intent !== "unknown") push("ثقة منخفضة — سأتحقق من الهدف قبل التنفيذ", "warn");
        const r = await handleClause(cl, style, attachedUrl, think, steps, onSteps);
        ctx.lastIntent = cl.intent;
        replies.push(r);
        if (r.files) allFiles.push(...r.files);
        if (r.choices || ctx.pending?.kind === "choice") {
          if (i < clauses.length - 1) push("توقفت عند اختيار مطلوب منك قبل متابعة بقية الأوامر", "warn");
          break;
        }
        if (think) push(`تحقق من نتيجة العملية ${i + 1}`, r.text === say("error", style) ? "fail" : "ok");
      }
      reply = replies.length === 1 ? replies[0] : {
        text: replies.map((r) => r.text).join("\n"),
        cards: replies.flatMap((r) => r.cards ?? []).slice(0, 8),
        choices: replies.find((r) => r.choices)?.choices,
        suggestions: replies[replies.length - 1].suggestions,
        undo: replies.find((r) => r.undo)?.undo ?? null,
        diagnosticCode: replies.find((r) => r.diagnosticCode)?.diagnosticCode,
        files: allFiles,
      };
      const first = clauses[0];
      userMsg.intent = first?.intent ?? null;
      userMsg.confidence = first?.confidence ?? null;
    }
  } catch (e) {
    const { reportError } = await import("@/lib/diagnostics");
    const rec = await reportError("ai", "handle-clause", e, { text: text.slice(0, 80) });
    reply = { text: `${say("error", style)} — ${isAr ? "رقم الخطأ" : "error"} ${rec.code}`, diagnosticCode: rec.code, suggestions: [isAr ? `اشرح الخطأ ${rec.code}` : `Explain error ${rec.code}`] };
  }

  const latency = Math.round(performance.now() - t0);
  const assistant: AiMessageRecord = {
    id: ctx.pending?.msgId && reply.choices ? ctx.pending.msgId : rid("a"),
    role: "assistant", content: reply.text, intent: userMsg.intent, confidence: userMsg.confidence, matchedPattern: null, typoCorrected: null,
    latencyMs: latency, actions, createdAt: new Date().toISOString(), cards: reply.choices ? undefined : reply.cards, choices: reply.choices,
    suggestions: reply.suggestions, undo: reply.undo ?? null, diagnosticCode: reply.diagnosticCode ?? null, steps: think ? [...steps] : undefined,
  };
  if (ctx.pending?.kind === "choice" && reply.choices) ctx.pending.msgId = assistant.id;
  await persist(userMsg, assistant);
  return { userMessage: userMsg, assistantMessage: assistant, actions: [...actions, ...(reply.actions ?? [])], matchedFiles: toMatched(reply.files ?? allFiles), cleared: reply.cleared };
}

/** ضغط المستخدم على بطاقة اختيار داخل المحادثة. */
export async function resolveAiChoice(messageId: string, optionId: string, onSteps?: StepFn): Promise<AiTurn> {
  void onSteps;
  const isAr = S().playback.language === "ar";
  const p = ctx.pending;
  const item = S().media.find((m) => m.id === optionId);
  let reply: Reply;
  if (p?.kind === "choice" && p.apply && item) {
    ctx.pending = null;
    try {
      reply = await p.apply(item);
    } catch {
      reply = { text: say("error", isAr ? "eg" : "en") };
    }
  } else reply = { text: isAr ? "الاختيار ده انتهت صلاحيته — اطلب الأمر تاني." : "That choice expired — please ask again." };
  const assistant: AiMessageRecord = {
    id: rid("a"), role: "assistant", content: reply.text, intent: "choose", confidence: 1, matchedPattern: null, typoCorrected: null, latencyMs: 0, actions: [],
    createdAt: new Date().toISOString(), cards: reply.cards, choices: reply.choices, suggestions: reply.suggestions, undo: reply.undo ?? null,
  };
  void messageId;
  await persist(assistant);
  return { userMessage: assistant, assistantMessage: assistant, actions: reply.actions ?? [], matchedFiles: toMatched(reply.files) };
}

export { ORDINALS, sameVia };
