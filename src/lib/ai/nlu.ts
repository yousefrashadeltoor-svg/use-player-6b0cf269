/**
 * USE PLAYER — محرك الفهم اللغوي المحلي (NLU).
 * دوال نقية (بدون واجهة أو متجر) يمكن اختبارها آلياً. لا يعتمد على جمل محفوظة؛ يعتمد على:
 *  تطبيع عربي/إنجليزي → جذوع وزوائد → مطابقة تقريبية (Levenshtein) → سمات (verbs/objects/markers) → تسجيل نوايا،
 *  مع تقسيم الأوامر المركبة واستخراج المُدخلات (مدة، نسبة، اسم، هدف، ترتيب...).
 */

export type IntentName =
  | "play" | "pause" | "resume" | "next" | "prev" | "seek" | "seek_to" | "back_ambiguous"
  | "volume_set" | "volume_delta" | "mute" | "unmute" | "speed" | "repeat" | "shuffle"
  | "timer_set" | "timer_cancel" | "navigate" | "open_settings" | "search" | "fav_add" | "fav_remove"
  | "pl_create" | "pl_add" | "pl_remove" | "pl_play" | "pl_delete" | "pl_rename" | "pl_reorder"
  | "rename_file" | "set_artist" | "set_album" | "set_cover" | "delete_file" | "restore" | "restore_last"
  | "move_to_folder" | "folder_create" | "theme" | "palette" | "language" | "stats" | "help" | "explain"
  | "diagnose" | "undo" | "affirm" | "deny" | "correct" | "choose" | "greet" | "thanks" | "who" | "chitchat"
  | "thinking_mode" | "video_op" | "eq" | "unknown";

export interface Slots {
  query?: string;
  target?: string; // الاسم الجديد / الوجهة
  name?: string;
  seconds?: number;
  percent?: number;
  value?: number | string;
  mode?: string;
  items?: string[];
  pronoun?: boolean;
  marker?: "artist" | "album" | "playlist" | "folder" | "file" | null;
  any?: boolean;
  direction?: "fwd" | "back" | "up" | "down";
  ordinal?: number;
  tab?: string;
  code?: string;
  negated?: boolean;
  order?: string[];
  sortHint?: string;
  field?: string;
}

export interface Clause {
  text: string;
  norm: string;
  tokens: string[];
  intent: IntentName;
  confidence: number;
  slots: Slots;
}

export type Dialect = "eg" | "ar" | "en";

/* ───────────────── تطبيع ───────────────── */

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function norm(input: string): string {
  let s = input.toLowerCase();
  s = s.replace(/[\u064B-\u065F\u0670\u0640]/g, ""); // تشكيل + تطويل
  s = s.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/گ/g, "ك").replace(/پ/g, "ب").replace(/چ/ig, "ج");
  s = s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  s = s.replace(/[“”«»"']/g, " ").replace(/[^\p{L}\p{N}:.\-_ ]/gu, " ");
  return s.replace(/\s+/g, " ").trim();
}

export function tokenize(n: string): string[] {
  return n.split(" ").filter(Boolean);
}

export function lev(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
      if (prev[j] < rowMin) rowMin = prev[j];
    }
    if (rowMin > max) return max + 1;
  }
  return prev[b.length];
}

/** هيكل الحروف الساكنة: يوحّد «ابيوسف» و«ابو يوسف» و«أبويوسف». */
export function skeleton(s: string): string {
  return norm(s).replace(/[اويه\s\-_.]/g, "").replace(/[aeiouy\s\-_.]/g, "");
}

function trigrams(s: string): Set<string> {
  const p = `  ${s} `;
  const out = new Set<string>();
  for (let i = 0; i < p.length - 2; i++) out.add(p.slice(i, i + 3));
  return out;
}

/** تشابه 0..1: تضمين كلمات + ثلاثيات + هيكل. */
export function similarity(query: string, target: string): number {
  const q = norm(query);
  const t = norm(target);
  if (!q || !t) return 0;
  if (q === t) return 1;
  const qt = tokenize(q).filter((w) => !STOP.has(w));
  const tt = tokenize(t);
  let best = 0;
  if (t.includes(q) && q.length >= 2) best = Math.max(best, 0.86 + Math.min(0.1, q.length / t.length / 10));
  if (qt.length) {
    let hit = 0;
    for (const w of qt) {
      if (tt.some((x) => x === w || (w.length >= 3 && (x.startsWith(w) || w.startsWith(x)) && Math.min(x.length, w.length) >= 3) || (w.length >= 4 && lev(x, w, 1) <= 1))) hit++;
    }
    best = Math.max(best, (hit / qt.length) * 0.9 * (hit / Math.max(qt.length, Math.min(tt.length, qt.length + 2))) ** 0.25);
  }
  const a = trigrams(q.replace(/ /g, ""));
  const b = trigrams(t.replace(/ /g, ""));
  let inter = 0;
  for (const g of a) if (b.has(g)) inter++;
  const dice = (2 * inter) / (a.size + b.size || 1);
  best = Math.max(best, dice * 0.9);
  const sk1 = skeleton(q);
  const sk2 = skeleton(t);
  if (sk1.length >= 3 && sk2.length >= 3) {
    if (sk1 === sk2) best = Math.max(best, 0.88);
    else if (sk2.includes(sk1) || sk1.includes(sk2)) best = Math.max(best, 0.74);
    else if (lev(sk1, sk2, 1) <= 1 && sk1.length >= 4) best = Math.max(best, 0.7);
  }
  return Math.min(1, best);
}

/* ───────────────── مفردات ───────────────── */

const STOP = new Set(
  ("بقولك بقولكم بص بصي يعم يسطا يصاحبي يا باشا يباشا يمعلم يعني كده كدا دي ده دا دول هو هي انت انتي ي لو سمحت سمحت من فضلك فضلك ممكن عايز عايزه عاوز عاوزه عايزين عاوزين اريد ابغي ابي نفسي حابب احب ياريت يارب برضو برده بردو تاني لسه لسا ايوه ايوا اه ليه فاهمني فاهم طيب طب خلاص اوعا اوعي حاجه حاجات شويه شوية بس " +
    "please pls can could you would me my i want wanna need the a an to for of some it that this just hey hi yo ok okay so then now دلوقتي دلوقت بقي حالا الان الاني كمان ياريت شويه لسه باشا يلا انا انت نفسي").split(" ")
);

const FILLERS_LEADING = /^(?:(?:بقولك|بصي|بص|يعم|يسطا|يصاحبي|يا باشا|يباشا|يمعلم|طيب|طب|ماشي|يلا|هيا|لو سمحت|من فضلك|ممكن|please|pls|hey|yo|ok|okay|so|well|listen|look)\s+)+/;

const NUM_WORDS: Record<string, number> = {
  صفر: 0, واحد: 1, واحده: 1, اثنين: 2, اتنين: 2, ثنين: 2, ثلاثه: 3, تلاته: 3, ثلاث: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, ستؤ: 6, سته: 6, ست: 6,
  سبعه: 7, سبع: 7, ثمانيه: 8, تمانيه: 8, تمن: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10, احداشر: 11, اتناشر: 12, اثنا: 12, خمستاشر: 15, عشرين: 20,
  ثلاثين: 30, تلاتين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, ثمانين: 80, تمانين: 80, تسعين: 90, مايه: 100, مئه: 100,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
};

const ORDINALS: Record<string, number> = {
  اول: 1, الاول: 1, الاولي: 1, الاوله: 1, first: 1, "1st": 1, تاني: 2, التاني: 2, الثاني: 2, الثانيه: 2, التانيه: 2, second: 2, "2nd": 2, تالت: 3, التالت: 3, الثالث: 3, الثالثه: 3, third: 3, "3rd": 3,
  رابع: 4, الرابع: 4, fourth: 4, خامس: 5, الخامس: 5, fifth: 5,
};

export function parseDurationSec(n: string): number | undefined {
  // 1:30
  const clock = n.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
  if (clock) return clock[3] ? +clock[1] * 3600 + +clock[2] * 60 + +clock[3] : +clock[1] * 60 + +clock[2];
  const unit = (u: string): number => (/^(ساع|hour|hr|h$)/.test(u) ? 3600 : /^(دقيق|دقايق|min|m$)/.test(u) ? 60 : 1);
  let total = 0;
  let found = false;
  const re = /(?:(نص|نصف|ربع|ثلث|half|quarter)\s+)?(\d+(?:\.\d+)?|[\p{L}]+)?\s*(ثانيه|ثانية|ثواني|ثوان|ثانيتين|ثانيتان|دقيقه|دقيقتين|دقيقتان|دقايق|دقائق|ساعه|ساعتين|ساعتان|ساعات|seconds?|secs?|minutes?|mins?|hours?|hrs?|s|m|h)(?![\p{L}])/giu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(n)) !== null) {
    const frac = m[1];
    const numTok = m[2];
    const u = unit(m[3]);
    let v: number | undefined;
    if (numTok && /^\d/.test(numTok)) v = parseFloat(numTok);
    else if (numTok && NUM_WORDS[numTok] !== undefined) v = NUM_WORDS[numTok];
    else if (/تين|تان/.test(m[3])) v = 2;
    if (frac) {
      const f = /نص|نصف|half/.test(frac) ? 0.5 : /ربع|quarter/.test(frac) ? 0.25 : 1 / 3;
      v = v === undefined ? f : v + f;
    }
    if (v === undefined) {
      if (numTok && !/^\d/.test(numTok) && NUM_WORDS[numTok] === undefined && !frac) {
        v = 1;
      } else v = 1;
    }
    total += v * u;
    found = true;
  }
  return found ? Math.round(total) : undefined;
}

function firstNumber(n: string): number | undefined {
  const m = n.match(/(\d+(?:\.\d+)?)/);
  if (m) return parseFloat(m[1]);
  for (const t of tokenize(n)) if (NUM_WORDS[t] !== undefined) return NUM_WORDS[t];
  return undefined;
}

/* ───────────────── مطابقة المفردات ───────────────── */

function stems(t: string): string[] {
  const out = [t];
  if (t.length > 3) {
    for (const p of ["وال", "فال", "بال", "لل", "ال"]) if (t.startsWith(p) && t.length > p.length + 1) out.push(t.slice(p.length));
    if (/^[وفبلهحتينا]/.test(t) && t.length > 4) out.push(t.slice(1));
    if (t.length > 4 && /(ها|هم|ني|لي|ك|ه|و|ي)$/.test(t)) out.push(t.replace(/(ها|هم|ني|لي|ك|ه|و|ي)$/, ""));
    if (t.length > 5 && /^(ال|ب|و)/.test(t) && /(ها|ه)$/.test(t)) out.push(t.replace(/^(ال|ب|و)/, "").replace(/(ها|ه)$/, ""));
  }
  return out;
}

const NO_FUZZY = new Set(["التاني", "التانيه", "الثاني", "التالي", "التاليه", "تايمر", "الاول", "اوقف", "وقف", "قدم", "رجع", "ارجع", "اسرع", "ابطا", "احذف", "امسح"]);
function tokHit(t: string, w: string): boolean {
  for (const s of stems(t)) {
    if (s === w) return true;
    if (w.length >= 6 && !NO_FUZZY.has(w) && !NO_FUZZY.has(s) && s.length >= 5 && Math.abs(s.length - w.length) <= 1 && lev(s, w, 1) <= 1) return true;
  }
  return false;
}

class Ctx {
  n: string;
  tokens: string[];
  constructor(n: string, tokens: string[]) {
    this.n = n;
    this.tokens = tokens;
  }
  has(...words: string[]): boolean {
    for (const w of words) {
      if (w.includes(" ")) {
        if ((" " + this.n + " ").includes(" " + w + " ")) return true;
      } else if (this.tokens.some((t) => tokHit(t, w))) return true;
    }
    return false;
  }
  idx(...words: string[]): number {
    for (let i = 0; i < this.tokens.length; i++) if (words.some((w) => !w.includes(" ") && tokHit(this.tokens[i], w))) return i;
    for (const w of words) if (w.includes(" ")) {
      const at = (" " + this.n + " ").indexOf(" " + w + " ");
      if (at >= 0) return this.n.slice(0, at).split(" ").filter(Boolean).length;
    }
    return -1;
  }
}

const V = {
  play: ["شغل", "اشغل", "تشغيل", "شغلي", "شغلو", "play", "putting", "عزف", "سمعني", "سمعيني", "اسمع", "سمع", "ابدا", "ابدء", "start", "هات", "هاتلي", "جيب", "جيبلي", "put", "اسمعني", "اعزف", "مشغل"],
  pause: ["وقف", "اوقف", "ايقاف", "استني", "استنا", "pause", "stop", "halt", "اسكت", "وقفها", "وقفه", "هولد", "hold"],
  resume: ["كمل", "كملها", "استمر", "استئناف", "resume", "continue", "كمله", "اكمل"],
  next: ["التالي", "التاليه", "التاليه", "بعده", "بعدها", "next", "skip", "عدي", "عديها", "تخطي", "تخطى", "التالى"],
  prev: ["السابق", "السابقه", "قبله", "قبلها", "فات", "فاتت", "previous", "prev", "اللي فات", "الاسبق"],
  back: ["رجع", "ارجع", "رجعني", "رجعلي", "back", "rewind", "ورا", "لورا", "وراء", "للخلف", "تاخير", "اخر"],
  fwd: ["قدم", "قدمها", "تقديم", "قدملي", "لف", "forward", "ffwd", "امام", "للامام", "قدام", "لقدام", "ahead"],
  seekto: ["روح ل", "اذهب ل", "go to", "jump to", "seek to", "وديني ل", "وصلني ل", "عند"],
  vol: ["صوت", "الصوت", "volume", "vol", "علو", "سماعه", "سماعات"],
  up: ["ارفع", "رفع", "علي", "اعلي", "عالي", "زود", "زيد", "increase", "raise", "up", "louder", "كبر", "اقوي", "قوي"],
  down: ["اخفض", "خفض", "وطي", "وطّي", "نزل", "قلل", "قلّل", "decrease", "lower", "down", "quieter", "softer", "صغر", "اهدي"],
  mute: ["كتم", "اكتم", "mute", "silence", "بدون صوت", "اسكتها"],
  unmute: ["فك الكتم", "unmute", "الغي الكتم", "رجع الصوت", "شغل الصوت", "فك كتم"],
  speed: ["سرعه", "السرعه", "speed", "tempo", "ابطا", "ابطئ", "بطيء", "اسرع", "أسرع", "faster", "slower", "slow", "fast"],
  repeat: ["كرر", "كررها", "تكرار", "repeat", "loop", "لوب", "اعاده", "اعيد", "عيد", "تكرر", "تكرر"],
  shuffle: ["عشوائي", "عشوائيا", "شفل", "shuffle", "random order", "اخلط", "خلط"],
  timer: ["مؤقت", "تايمر", "timer", "sleep", "نوم", "المؤقت"],
  playlist: ["قايمه", "قائمه", "قوائم", "قوايم", "بلاي ليست", "بلايليست", "playlist", "playlists", "ليست", "القايمه", "القائمه"],
  create: ["اعمل", "اعملي", "انشئ", "انشاء", "انشي", "اكريت", "create", "make", "سوي", "اصنع", "كون", "كونلي", "new", "جديده", "جديد"],
  add: ["ضيف", "اضف", "اضافه", "زود", "ادخل", "add", "include", "insert", "حط", "حطي", "حطلي", "put"],
  remove: ["شيل", "شيلي", "ازل", "ازاله", "remove", "طلع", "امسح من", "احذف من", "delete from", "take out", "اخرج"],
  del: ["احذف", "امسح", "مسح", "حذف", "delete", "trash", "ازاله", "ارمي", "تخلص", "اتخلص", "remove file", "clear"],
  restore: ["استرجع", "استرجاع", "استعيد", "استعاده", "restore", "undelete", "bring back", "رجعه", "رجعها", "هات تاني", "رجّع"],
  rename: ["غير اسم", "غير", "عدل", "بدل", "سمي", "سمّي", "rename", "change", "edit", "update", "اسم", "غيّر", "عدّل", "بدّل", "حول"],
  artist: ["فنان", "مطرب", "مغني", "artist", "singer", "الفنان", "المطرب", "مغنيه"],
  album: ["البوم", "ألبوم", "album", "الالبوم"],
  cover: ["غلاف", "الغلاف", "cover", "artwork", "صوره الغلاف", "كفر", "thumbnail"],
  open: ["افتح", "افتحلي", "روح", "اذهب", "open", "go", "show", "اعرض", "اعرضلي", "وريني", "ورّيني", "وديني", "navigate", "view"],
  search: ["ابحث", "دور", "دورلي", "لاقي", "search", "find", "look", "فين", "اين", "where"],
  fav: ["مفضله", "المفضله", "المفضلات", "favorite", "favourite", "favorites", "لايك", "like", "اعجاب", "قلب", "heart", "star", "نجمه"],
  folder: ["مجلد", "فولدر", "المجلد", "folder", "directory", "دليل"],
  theme: ["ثيم", "الثيم", "مظهر", "المظهر", "theme", "skin", "تصميم", "شكل", "الشكل", "look", "style"],
  palette: ["لون", "الوان", "الالوان", "اللون", "color", "colour", "colors", "palette", "ميكس", "تدرج"],
  lang: ["لغه", "اللغه", "language", "عربي", "عربى", "انجليزي", "انجليزى", "english", "arabic"],
  stats: ["كام", "عدد", "كم", "how many", "count", "احصائيات", "احصاء", "stats"],
  help: ["ساعدني", "مساعده", "help", "تقدر", "اقدر", "ايه الي تقدر", "تعمل ايه", "ممكن تعمل", "what can you", "امكانياتك"],
  explain: ["اشرح", "فسر", "explain", "يعني ايه", "what is", "ايه هو", "ايه هي", "عرفني", "وضح", "ازاي", "how do i", "how to", "كيف"],
  fix: ["خطا", "الخطا", "error", "مشكله", "المشكله", "problem", "رقم", "code", "كود"],
  undo: ["تراجع", "undo", "الغي", "الغاء", "cancel", "ارجع في", "متعملش", "ماتعملش", "ما تعملش", "لا تفعل", "dont", "don't", "don t", "dont do", "do not", "هتعملش", "لاتفعل", "خلاص متعملش"],
  affirm: ["ايوه", "ايوا", "اه", "ايوة", "نعم", "صح", "بالظبط", "بالضبط", "تمام", "ماشي", "اكيد", "yes", "yeah", "yep", "yup", "ok", "okay", "sure", "اوكي", "ياس", "طبعا", "موافق", "اكيد", "صحيح", "exactly", "correct", "right", "اه صح", "اه ماشي", "ااه", "امين"],
  deny: ["لا", "لأ", "لاء", "no", "nope", "nah", "مش كده", "غلط", "wrong", "مش موافق", "لالا", "كلا"],
  greet: ["اهلا", "مرحبا", "هاي", "هلا", "سلام", "صباح", "مساء", "hello", "hi", "hey", "hola", "السلام عليكم", "ازيك", "ازيكم", "عامل ايه", "عامله ايه", "هلو", "يا هلا"],
  thanks: ["شكرا", "تسلم", "تسلم ايدك", "thanks", "thank you", "thx", "ميرسي", "مرسي", "يسلمو", "الله يخليك", "ممنون", "جزاك"],
  who: ["مين انت", "انت مين", "who are you", "what are you", "اسمك", "انت ايه", "مين اللي عملك", "who made you", "مين المطور"],
  thinking: ["thinking", "ثينكنج", "تفكير", "فكر", "وضع التفكير", "deep"],
  eq: ["اكوالايزر", "ايكوالايزر", "معادل", "equalizer", "eq", "باس", "bass", "جهير", "treble", "تريبل", "reverb", "صدي"],
  video: ["فيديو", "video", "ترجمه", "ترجمة", "subtitle", "subtitles", "سطوع", "brightness", "دوران", "دوّر", "rotate", "pip", "نافذه عائمه", "ملء الشاشه", "fullscreen", "aspect", "نسبه العرض"],
};

const MEDIA_NOUNS = ["اغنيه", "اغاني", "اغنيات", "موسيقي", "مقطع", "فيديو", "فلم", "فيلم", "ملف", "ملفات", "song", "songs", "track", "tracks", "music", "video", "movie", "file", "files", "clip", "صوره", "صور", "كتاب", "مستند", "pdf", "document", "image", "photo", "ترك", "تراك", "اغنيتين", "حاجه", "حاجات", "something", "anything"];
const ANY_WORDS = ["اي", "ايه", "اى", "اى حاجه", "any", "something", "anything", "random", "عشوائيه", "اي حاجه", "اى اغنيه", "اي اغنيه", "اي فيديو", "اى فيديو", "whatever", "surprise", "فاجئني", "فاجئنى", "حاجه كده", "اي حاجة"];
const PRONOUNS = ["دي", "ده", "دا", "دول", "هي", "هو", "ها", "it", "this", "that", "them", "these", "those", "فيها", "منها", "عليها", "اللي شغاله", "الحاليه", "الحالي", "اللي شغال", "current", "الي شغاله", "شغاله دلوقتي", "دلوقتي"];
const TABS: Array<[string, string[]]> = [
  ["home", ["الرئيسيه", "home", "البيت", "الصفحه الرئيسيه", "الرئيسية"]],
  ["player", ["المشغل", "player", "صفحه التشغيل", "الموسيقي", "now playing", "شغال دلوقتي"]],
  ["songs", ["الاغاني", "اغاني", "songs", "tracks", "الاغنيات"]],
  ["artists", ["الفنانين", "فنانين", "artists", "المطربين"]],
  ["albums", ["الالبومات", "البومات", "albums"]],
  ["playlists", ["القوائم", "قوائم التشغيل", "playlists", "بلاي ليست", "قوايم"]],
  ["folders", ["المجلدات", "مجلدات", "folders", "فولدرات"]],
  ["videos", ["الفيديوهات", "فيديوهات", "videos", "الافلام"]],
  ["images", ["الصور", "صور", "images", "photos", "المعرض", "gallery", "الذكريات"]],
  ["documents", ["المستندات", "مستندات", "documents", "كتب", "pdf", "الكتب", "docs"]],
  ["favorites", ["المفضله", "المفضلات", "favorites", "favourites"]],
  ["equalizer", ["المعادل", "الاكوالايزر", "equalizer", "ايكوالايزر"]],
  ["ai", ["المساعد", "assistant", "ai", "الشات"]],
  ["storage", ["التخزين", "storage", "المساحه"]],
  ["trash", ["المحذوفات", "السله", "trash", "recycle", "المهملات", "سله المحذوفات"]],
];

/* ───────────────── تقسيم الأوامر المركبة ───────────────── */

const ALL_VERB_STEMS = new Set<string>([
  ...V.play, ...V.pause, ...V.resume, ...V.next, ...V.prev, ...V.back, ...V.fwd, ...V.create, ...V.add, ...V.remove, ...V.del, ...V.restore,
  ...V.rename, ...V.open, ...V.search, ...V.repeat, ...V.shuffle, ...V.mute, ...V.unmute, "خلي", "خلّي", "خليها", "خليه", "اعمل", "ابعت", "ابعتلي", "اضبط", "ظبط", "نظم", "رتب", "حدد", "اختار", "حمل", "نزل", "افتح", "سجل",
].filter((w) => !w.includes(" ")).map((w) => norm(w)));

const HARD_SEP = /\s*(?:[;؛\n]|،|(?:\s|^)(?:ثم|وبعدين|بعدين|وبعدها|وبعد كده|بعد كده|وبعد ذلك|بعد ذلك|and then|then|after that|afterwards|وكمان|كمان|also)\s)/giu;

export function splitClauses(text: string): string[] {
  const rough = text.split(HARD_SEP).map((x) => x?.trim()).filter((x): x is string => !!x && x.length > 0);
  const out: string[] = [];
  for (const part of rough) {
    const words = part.split(/\s+/);
    let cur: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const nw = norm(w);
      const isAndVerb = /^و.{2,}/.test(nw) && cur.length >= 2 && ALL_VERB_STEMS.has(nw.slice(1)) && !ALL_VERB_STEMS.has(nw);
      const standaloneAnd = (nw === "و" || nw === "and") && words[i + 1] && ALL_VERB_STEMS.has(norm(words[i + 1])) && cur.length >= 2;
      if (isAndVerb) {
        out.push(cur.join(" "));
        cur = [w.slice(1)];
      } else if (standaloneAnd) {
        out.push(cur.join(" "));
        cur = [];
      } else cur.push(w);
    }
    if (cur.length) out.push(cur.join(" "));
  }
  return out.length ? out : [text];
}

export function detectDialect(text: string): Dialect {
  const latin = (text.match(/[a-z]/gi) || []).length;
  const arab = (text.match(/[\u0600-\u06FF]/g) || []).length;
  if (latin > arab * 1.2) return "en";
  const n = norm(text);
  const eg = /(^| )(ازاي|عايز|عاوز|عايزه|دي|ده|كده|يسطا|ايه|ليه|دلوقتي|بتاع|بتاعت|اللي|مش|لسه|لسا|احا|اوعي|برضو|هو|فين|شوية|حاجه|يعم|بقولك|خلي|خليها|هات|سيب|ايوه|اه|ماشي|يلا)( |$)/.test(n);
  return eg ? "eg" : "ar";
}

/* ───────────────── استخراج الأسماء والأهداف ───────────────── */

const NAME_MARKERS = ["اسمها", "اسمه", "باسم", "بأسم", "named", "called", "اسم", "عنوانها", "سميها", "سميه"];
const TARGET_MARKERS = ["لاسم", "لاسمه", "للاسم", "الي", "لـ", "to", "as", "into", "ل"];

function stripLead(n: string): string {
  return n.replace(FILLERS_LEADING, "").trim();
}

/** يزيل كلمات النية والحشو ويبقي «موضوع الطلب». */
export function extractQuery(n: string, extraDrop: string[] = []): string {
  const drop = new Set<string>([
    ...STOP, ...Object.values(V).flat().filter((w) => !w.includes(" ")).map(norm),
    "اغنيه", "اغاني", "اغنيات", "ملف", "ملفات", "مقطع", "song", "songs", "track", "tracks", "file", "files", "music", "play", "قايمه", "قائمه", "تشغيل", "playlist",
    "ل", "لل", "في", "فى", "من", "علي", "على", "الي", "الى", "بتاع", "بتاعه", "بتاعت", "بتاعة", "خاصه", "الخاصه", "اللي", "الي", "ال", "اسمها", "اسمه", "بعنوان", "by", "from", "in", "on", "of", "with", "and", "و", "مع",
    ...extraDrop.map(norm),
  ]);
  const toks = tokenize(n).filter((t) => {
    if (drop.has(t)) return false;
    if (/^\d+$/.test(t)) return true;
    if (/^(ثانيه|ثواني|دقيقه|دقايق|ساعه)$/.test(t)) return false;
    return !stems(t).some((s) => drop.has(s) && s.length > 2 && t.length <= s.length + 2 && (s === t || V.play.map(norm).includes(s)));
  });
  return toks.join(" ").trim();
}

function afterMarker(n: string, markers: string[]): string | undefined {
  const toks = tokenize(n);
  for (let i = 0; i < toks.length; i++) {
    if (markers.some((m) => norm(m) === toks[i])) {
      const rest = toks.slice(i + 1).join(" ").trim();
      if (rest) return rest;
    }
  }
  return undefined;
}

function splitItems(s: string): string[] {
  return s
    .split(/\s*(?:،|,|\+|\s+و\s+|\s+and\s+|\s+&\s+|\s+مع\s+)\s*/iu)
    .map((x) => x.trim())
    .filter(Boolean);
}

/* ───────────────── التصنيف ───────────────── */

const clause = (text: string, norm_: string, tokens: string[], intent: IntentName, confidence: number, slots: Slots = {}): Clause => ({
  text, norm: norm_, tokens, intent, confidence, slots,
});

export function classifyClause(text: string): Clause {
  const n0 = norm(text);
  const n = stripLead(n0);
  const tokens = tokenize(n);
  const c = new Ctx(n, tokens);
  const mk = (intent: IntentName, conf: number, slots: Slots = {}) => clause(text, n, tokens, intent, conf, slots);
  if (!n) return mk("unknown", 0);

  // رقم خطأ أو مرجع حادثة
  const code = text.match(/\b(\d{6})\b/)?.[1] ?? text.match(/INC-[A-Z0-9]{6}/i)?.[0]?.toUpperCase();
  if (code && !/ثانيه|دقيقه|ساعه|second|minute/.test(n)) return mk("diagnose", 0.95, { code });
  if (c.has("اشرح الخطا", "explain error", "explain the error") || (c.has(...V.fix) && c.has(...V.explain))) return mk("diagnose", 0.7, {});

  const PR = c.has(...PRONOUNS) || /(^| )(?:ضيف|حط|شيل|احذف|امسح|شغل|رجع|استرجع|سمي|غير|عدل|add|put)(?:ها|ه|هم|هن)( |$)/.test(n) || /(^| )(?:للمفضله|فيها|منها)( |$)/.test(n);
  const solo = tokens.length <= 3;
  const nonStop = tokens.filter((t) => !STOP.has(t));

  // تصحيح: «لا، قصدي التاني»
  if (c.has("قصدي", "قصدى", "التاني", "التانيه", "غيره", "الاخر", "الاخري", "the other", "another one", "i meant", "not that", "مش دي", "مش ده", "اللي بعده") && (c.has(...V.deny) || c.has("قصدي", "i meant", "التاني", "the other", "غيره", "غيرها", "مش دي", "مش ده"))) {
    const ord = tokens.map((t) => ORDINALS[t]).find((x) => x !== undefined);
    return mk("correct", 0.9, { ordinal: ord ?? 2, query: extractQuery(n, ["قصدي", "لا", "التاني", "no", "i", "meant", "the", "other"]) });
  }

  // اختيار بالترتيب/الوصف (لعرض الخيارات)
  const ordHit = tokens.map((t) => ORDINALS[t]).find((x) => x !== undefined);
  const choiceHints = c.has("مدته اطول", "اطول", "الاطول", "longest", "الاقصر", "اقصر", "shortest", "في المجلد", "folder", "امبارح", "yesterday", "الاحدث", "الاقدم", "newest", "oldest", "اللي كان شغال", "اللي في");
  if (ordHit && nonStop.length <= 3 && !c.has(...V.play, ...V.del, ...V.add)) return mk("choose", 0.85, { ordinal: ordHit });
  if (/^\d$/.test(n) && +n >= 1 && +n <= 9) return mk("choose", 0.8, { ordinal: +n });
  if (choiceHints && nonStop.length <= 6 && !c.has(...V.play, ...V.del, ...V.create, ...V.rename)) return mk("choose", 0.7, { query: n, sortHint: n });

  // تراجع / إلغاء
  if (c.has(...V.undo) && (nonStop.length <= 5 || c.has("متعملش", "ماتعملش", "ما تعملش", "dont", "don't", "لا تفعل", "تراجع", "undo")) && !c.has(...V.timer, "مؤقت")) return mk("undo", 0.9, { negated: true });

  // مشاعر / اجتماعي
  if (c.has(...V.who)) return mk("who", 0.9);
  if (c.has(...V.thanks) && nonStop.length <= 4) return mk("thanks", 0.9);
  if (c.has("وضع التفكير", "thinking mode", "thinking") && (c.has("فعل", "شغل", "اقفل", "اوقف", "على", "off", "on", "فعّل", "enable", "disable", "عطل", "الغي", "turn"))) {
    const off = c.has("اقفل", "اوقف", "off", "disable", "عطل", "الغي", "turn off");
    return mk("thinking_mode", 0.9, { value: off ? "off" : "on" });
  }

  // إيجاب / سلب مختصر
  if (solo && tokens.some((t) => V.affirm.some((a) => tokHit(t, norm(a)))) && tokens.every((t) => V.affirm.some((a) => tokHit(t, norm(a))) || STOP.has(t))) return mk("affirm", 0.85);
  if (solo && tokens.some((t) => V.deny.some((a) => tokHit(t, norm(a)))) && tokens.every((t) => V.deny.some((a) => tokHit(t, norm(a))) || STOP.has(t))) return mk("deny", 0.85);
  if (c.has(...V.greet) && nonStop.length <= 3 && !c.has(...V.play)) return mk("greet", 0.85);

  // استرجاع
  const lastDel = c.has("مسحته", "حذفته", "مسحتها", "حذفتها", "اللي مسحته", "اخر حاجه مسحتها", "what i deleted", "last deleted", "just deleted", "اتمسح", "اللي اتمسح", "اتحذف", "اللي اتحذف", "deleted");
  if (c.has(...V.restore) || (c.has(...V.back) && lastDel)) {
    if (lastDel && !c.has("ملف") || (lastDel && nonStop.length <= 5)) return mk("restore_last", 0.9);
  }
  if (c.has(...V.restore) && !c.has(...V.timer)) return mk("restore", 0.85, { query: extractQuery(n, ["استرجع", "restore"]), pronoun: PR });

  // مؤقت النوم
  if (c.has(...V.timer) || (c.has("اقفل بعد", "وقف بعد", "stop after", "sleep in", "sleep after", "اطفي بعد", "نيمني") && !!parseDurationSec(n))) {
    if (c.has("الغي", "الغاء", "cancel", "امسح", "شيل", "ايقاف", "اوقف", "off", "stop") && parseDurationSec(n) === undefined) return mk("timer_cancel", 0.88);
    const sec = parseDurationSec(n);
    if (c.has("نهايه الاغنيه", "نهاية الاغنية", "end of track", "end of song", "اخر الاغنيه", "بعد الاغنيه") || (!sec && c.has("نهايه", "end"))) return mk("timer_set", 0.88, { mode: "end_of_track" });
    return mk("timer_set", sec ? 0.9 : 0.6, { seconds: sec, mode: "duration" });
  }
  if (c.has("اقفل بعد", "وقف بعد", "stop after", "sleep in", "sleep after") && parseDurationSec(n)) return mk("timer_set", 0.9, { seconds: parseDurationSec(n), mode: "duration" });

  // تحكم بالصوت
  const volWord = c.has(...V.vol);
  const pct = (text.match(/(\d{1,3})\s*%/) ?? n.match(/(\d{1,3})\s*(?:بالمايه|بالمئه|بالميه|percent|في المايه|في المئه|في الميه|في المائه|فى الميه)/))?.[1];
  if (c.has(...V.unmute)) return mk("unmute", 0.9);
  if (c.has(...V.mute) && !c.has(...V.timer)) return mk("mute", 0.88);
  if (volWord || (c.has(...V.up, ...V.down) && c.has("الصوت", "صوت", "volume", "louder", "quieter", "softer", "اعلي", "عالي", "وطي")) || c.has("louder", "quieter", "softer", "وطي", "وطّي")) {
    if (pct) return mk("volume_set", 0.92, { percent: Math.min(100, +pct) });
    const num = firstNumber(n);
    if (num !== undefined && num <= 100 && c.has("خلي", "خليه", "اضبط", "ظبط", "set", "خلّي", "على", "الى", "to", "ل") && !c.has(...V.up, ...V.down)) return mk("volume_set", 0.85, { percent: num });
    if (c.has("اقصي", "اعلي حاجه", "ماكس", "max", "maximum", "full", "كامل")) return mk("volume_set", 0.85, { percent: 100 });
    if (c.has("نص", "نصف", "half", "متوسط", "medium")) return mk("volume_set", 0.8, { percent: 50 });
    if (c.has(...V.down)) return mk("volume_delta", 0.85, { direction: "down", percent: num && num <= 50 ? num : 10 });
    if (c.has(...V.up)) return mk("volume_delta", 0.85, { direction: "up", percent: num && num <= 50 ? num : 10 });
    if (volWord) return mk("volume_delta", 0.5, { direction: "up" });
  }

  // السرعة
  if (c.has(...V.speed)) {
    const x = n.match(/(\d(?:\.\d+)?)\s*x/)?.[1] ?? n.match(/(\d(?:\.\d+)?)/)?.[1];
    if (x) return mk("speed", 0.9, { value: Math.max(0.25, Math.min(4, +x)) });
    if (c.has("ابطا", "ابطئ", "بطيء", "slower", "slow")) return mk("speed", 0.85, { value: "slower" });
    if (c.has("اسرع", "faster", "fast")) return mk("speed", 0.85, { value: "faster" });
    if (c.has("عادي", "طبيعي", "normal", "reset", "افتراضي")) return mk("speed", 0.85, { value: 1 });
    return mk("speed", 0.5, {});
  }

  // معادل
  if (c.has(...V.eq) && !c.has(...V.play)) {
    const preset = ["rock", "pop", "jazz", "classical", "bass", "treble", "vocal", "electronic", "flat", "normal", "dance", "hiphop", "acoustic", "lounge"].find((p) => n.includes(p)) ??
      (c.has("باس", "جهير") ? "bass" : c.has("روك") ? "rock" : c.has("جاز") ? "jazz" : c.has("كلاسيك") ? "classical" : undefined);
    return mk("eq", 0.85, { mode: preset, direction: c.has("وطي", "قلل", "اخفض", "reduce", "less", "lower") ? "down" : "up", percent: firstNumber(n) });
  }

  // التكرار / العشوائي
  if (c.has(...V.repeat) && !c.has(...V.playlist.map(norm), "ابدأ")) {
    if (c.has("الغي", "وقف", "off", "stop", "بدون", "no", "ايقاف", "اطفي")) return mk("repeat", 0.9, { mode: "off" });
    if (c.has("الكل", "all", "القايمه", "القائمه", "playlist", "كلهم")) return mk("repeat", 0.9, { mode: "all" });
    if (c.has("واحده", "الاغنيه", "الملف", "one", "this", "track", "single", "دي", "ده", "نفسها", "نفسه")) return mk("repeat", 0.9, { mode: "one" });
    return mk("repeat", 0.7, { mode: "toggle" });
  }
  if (c.has(...V.shuffle) || c.has("random order", "ترتيب عشوائي", "خلط")) return mk("shuffle", 0.88, { mode: c.has("الغي", "وقف", "off", "stop", "بدون", "no") ? "off" : "on" });

  // تحريك الزمن
  const dur = parseDurationSec(n);
  const hasBack = c.has(...V.back);
  if (hasBack && c.has("فاتت", "فات", "السابقه", "السابق", "previous", "قبلها", "قبله") && dur === undefined) return mk("prev", 0.85);
  const hasFwd = c.has(...V.fwd) || c.has("skip ahead", "skip forward", "تخطي ل", "forward");
  if (c.has(...V.seekto) && (dur !== undefined || /\d/.test(n))) {
    return mk("seek_to", 0.88, { seconds: dur ?? firstNumber(n) });
  }
  if ((hasFwd || c.has("skip")) && dur !== undefined) return mk("seek", 0.9, { seconds: dur, direction: "fwd" });
  if (hasFwd && !c.has(...V.next)) return mk("seek", 0.7, { seconds: 10, direction: "fwd" });
  if (hasBack || c.has("rewind")) {
    const q = extractQuery(n, ["رجع", "ارجع", "back", "rewind"]).replace(/\b\d+(?:\.\d+)?\b/g, "").replace(/(^| )(seconds?|secs?|minutes?|mins?|hours?|ثانيه|ثواني|دقيقه|دقايق|دقيقتين|ساعه|نص|نصف|ربع|ثلث|half|quarter|s|m)(?= |$)/g, " ").trim();
    if (dur !== undefined && !q) return mk("seek", 0.9, { seconds: dur, direction: "back" });
    if (!q || q === "ثانيه") return mk("seek", 0.65, { seconds: dur ?? 10, direction: "back" });
    return mk("back_ambiguous", 0.7, { query: q, seconds: dur, pronoun: PR });
  }

  // التنقل بين المقاطع
  if (c.has(...V.next) && !c.has(...V.playlist.map(norm)) && nonStop.length <= 5) return mk("next", 0.88);
  if (c.has(...V.prev) && nonStop.length <= 5 && !c.has("رجع")) return mk("prev", 0.85);
  if (c.has("اللي بعده", "اللي بعدها", "الي بعدها", "الي بعده")) return mk("next", 0.85);
  if (c.has("اللي قبله", "اللي قبلها", "اللي فات", "الي فات", "الي قبله")) return mk("prev", 0.85);

  // إدارة قوائم التشغيل
  const isPl = c.has(...V.playlist);
  const PL_PRON = c.has("فيها", "فيه", "ليها", "للقايمه", "في القايمه", "to it", "into it", "in it", "to the playlist");
  if (isPl && c.has(...V.create)) {
    const nameRaw = afterMarker(n, NAME_MARKERS);
    let name = nameRaw;
    let items: string[] | undefined;
    const addIdx = c.idx("وحط", "وضيف", "وزود", "وضع", "حط", "ضيف", "اضف", "add", "put", "with", "فيها", "وفيها", "وادخل");
    if (name) {
      const cut = name.split(/\s+(?:وحط|وضيف|وزود|وفيها|وضع|and add|and put|حط|ضيف|add|with|فيها)\s+/i);
      name = cut[0].trim();
    }
    if (addIdx >= 0 && tokens.slice(addIdx).length > 1) {
      const rest = tokens.slice(addIdx + 1).join(" ");
      const body = extractQuery(rest, ["فيها", "فيه", "فى", "في", "ملفات", "اغاني"]) || rest;
      items = splitItems(body).filter((x) => x.length > 1);
      return mk("pl_create", 0.92, { name: name || undefined, items, order: body.split(/\s+و(?=\p{L})/u).map((x) => x.trim()).filter(Boolean) });
    }
    if (!name) {
      const pre = addIdx >= 0 ? tokens.slice(0, addIdx).join(" ") : n;
      name = extractQuery(pre, ["اعمل", "جديده", "جديد", "create", "make", "new", "اعمللي"]) || undefined;
    }
    return mk("pl_create", 0.92, { name, items });
  }
  if (isPl && c.has("اشتغل", "شغل", "play", "شغلها", "ابدا") && !c.has(...V.add, ...V.remove)) {
    return mk("pl_play", 0.88, { query: extractQuery(n, ["قايمه", "playlist"]), pronoun: PR });
  }
  if (isPl && c.has(...V.del, "امسح", "احذف") && !c.has(...V.remove)) return mk("pl_delete", 0.85, { query: extractQuery(n), pronoun: PR });
  if (isPl && c.has(...V.rename) && c.has("اسم", "rename", "سمي", "سميها")) {
    const target = afterMarker(n, [...TARGET_MARKERS, "لاسم", "باسم"]) ;
    return mk("pl_rename", 0.85, { target, query: extractQuery(n, ["اسم", "غير", "rename"]), pronoun: PR });
  }
  if (c.has("خلي دي الاول وبعدها دي", "قدم", "اخر", "اولا") && c.has("الاول", "اول", "first", "الاخر", "اخر", "last", "بعدها", "after", "قبل", "before", "الاخير", "في الاول", "اولا")) {
    if (c.has("الاول", "first", "بعدها", "after", "قبل", "before") && c.has("خلي", "خليه", "خليها", "حط", "اعمل", "make", "put", "move", "حرك", "نقل", "رتب")) {
      const parts = n.split(/\s+(?:وبعدها|وبعده|بعدها|بعده|وبعد كده|then|after that|and then|بعد كده|وبعدين)\s+/);
      return mk("pl_reorder", 0.8, { order: parts.map((p) => extractQuery(p, ["خلي", "الاول", "اول", "first", "make", "دي", "ده"])).filter(Boolean) });
    }
  }
  if (c.has(...V.remove) || (c.has("شيل", "ازل") && true)) {
    if (!c.has(...V.del.filter((w) => w !== "احذف" && w !== "امسح")) || c.has("من", "from")) {
      return mk("pl_remove", 0.84, { query: extractQuery(n, ["شيل", "من", "القايمه", "قايمه", "remove", "from", "playlist"]), pronoun: PR, marker: isPl ? "playlist" : null });
    }
  }
  if (!c.has(...V.fav) && (c.has(...V.add) && (isPl || PL_PRON)) || c.has("add to playlist", "ضيف ل", "حط في", "حطها في", "ضيفها ل", "ضيفها في")) {
    const targetPl = isPl ? afterMarker(n, ["في", "ل", "to", "into", "للقايمه", "لقايمه", "قايمه", "playlist", "القايمه", "بلاي ليست"]) : undefined;
    const body = extractQuery(n, ["القايمه", "قايمه", "ضيف", "حط", "فيها", "add", "to", "playlist", "في"]);
    return mk("pl_add", 0.84, { query: body, target: targetPl, items: splitItems(body), order: body.split(/\s+و(?=\p{L})/u).map((x) => x.trim()).filter(Boolean), pronoun: PR || PL_PRON, marker: "playlist" });
  }

  // تعديل الملفات: اسم/فنان/ألبوم/غلاف
  if (c.has(...V.cover) && (c.has(...V.rename, "حط", "ضيف", "اضف", "set", "use", "خلي", "ابعت", "ابعتلي", "change", "عايز") || solo)) {
    return mk("set_cover", 0.85, { query: extractQuery(n, ["غير", "غلاف", "الغلاف", "cover", "change", "set"]), pronoun: PR });
  }
  if (c.has(...V.artist) && c.has(...V.rename)) {
    const rest = extractQuery(n, ["غير", "فنان", "artist", "اسم", "الفنان", "المطرب"]);
    const target = afterMarker(n, ["الي", "to", "as", "لاسم", "باسم"]) ?? (rest.replace(/(^| )ل(?=[\p{L}]{3,})/u, "$1") || undefined);
    return mk("set_artist", 0.85, { target, query: "", pronoun: true });
  }
  if (c.has(...V.album) && c.has(...V.rename)) {
    const rest = extractQuery(n, ["غير", "البوم", "album", "اسم", "الالبوم"]);
    const target = afterMarker(n, ["الي", "to", "as", "لاسم", "باسم"]) ?? (rest.replace(/(^| )ل(?=[\p{L}]{3,})/u, "$1") || undefined);
    return mk("set_album", 0.85, { target, query: "", pronoun: true });
  }
  if (c.has(...V.rename) && (c.has("ملف", "الملف", "file", "اسم", "rename", "سمي", "الاغنيه", "الفيديو", "اغنيه", "song")) && !c.has(...V.theme, ...V.lang)) {
    // «عدل الملف بتاع أ لاسم ب»
    const m = n.match(/(?:ملف|الملف|اغنيه|الاغنيه|اسم|الاسم|file|song|track)\s+(?:بتاع\s+|بتاعت\s+|ال\s+)?(.+?)\s+(?:لاسم|للاسم|لاسمه|باسم|الي اسم|الى اسم|الي|الى|ل|to|as|into)\s+(.+)$/);
    if (m) return mk("rename_file", 0.9, { query: m[1].trim(), target: m[2].trim() });
    const t = afterMarker(n, ["لاسم", "للاسم", "باسم", "الي", "to", "as", "into"]);
    if (t) return mk("rename_file", 0.78, { query: extractQuery(n.split(/\s(?:لاسم|للاسم|باسم|الي|to|as|into)\s/)[0], ["غير", "عدل", "اسم", "ملف", "rename", "change", "edit"]), target: t, pronoun: PR });
    return mk("rename_file", 0.5, { query: extractQuery(n, ["غير", "عدل", "اسم", "ملف"]) });
  }

  // حذف
  if (c.has(...V.del) && !c.has(...V.playlist.map(norm)) && !c.has(...V.timer)) {
    const forever = c.has("نهائي", "نهائيا", "permanently", "forever", "للابد", "خالص");
    return mk("delete_file", 0.85, { query: extractQuery(n, ["احذف", "امسح", "delete", "نهائي", "نهائيا"]), pronoun: PR, mode: forever ? "forever" : "trash" });
  }

  // مجلدات
  if (c.has(...V.folder)) {
    if (c.has(...V.create)) return mk("folder_create", 0.88, { name: afterMarker(n, NAME_MARKERS) ?? extractQuery(n, ["مجلد", "جديد", "folder", "اعمل", "create"]) });
    if (c.has(...V.add, "انقل", "نقل", "move", "حط", "خلي") && (c.has("في", "فى", "الي", "to", "into", "جوه", "داخل"))) {
      const t = afterMarker(n, ["المجلد", "مجلد", "folder"]) ?? afterMarker(n, ["في", "الي", "to", "into", "جوه", "داخل"]);
      const body = n.split(/\s(?:في|فى|الي|الى|to|into|جوه|داخل)\s+(?:المجلد|مجلد|ال?فولدر|folder)/)[0];
      return mk("move_to_folder", 0.84, { query: extractQuery(body, ["حط", "الملفات", "انقل", "move", "put"]), target: t, items: splitItems(extractQuery(body, ["حط", "الملفات", "انقل", "move", "put"])), pronoun: PR });
    }
  }

  // مفضلة
  if (c.has(...V.fav)) {
    if (c.has("شيل", "ازل", "remove", "unlike", "الغي", "من المفضله") && c.has("من", "شيل", "unlike", "remove")) return mk("fav_remove", 0.85, { query: extractQuery(n, ["شيل", "من", "المفضله", "remove", "unlike"]), pronoun: PR });
    if (c.has(...V.add, "اضافه", "like", "حب", "احب", "فضل", "favorite", "favourite", "حط", "ضيف", "خلي", "اضف")) return mk("fav_add", 0.85, { query: extractQuery(n, ["مفضله", "المفضله", "للمفضله", "حط", "ضيف", "ضيفها", "حطها", "ضيفه", "حطه", "add", "favorite", "favorites", "to", "في", "ل"]), pronoun: PR });
    if (c.has(...V.open, "شغل", "play")) return mk(c.has("شغل", "play") ? "pl_play" : "navigate", 0.8, { tab: "favorites", query: "المفضله" });
  }

  // الثيم والألوان واللغة
  if (c.has(...V.lang) && (c.has("غير", "خلي", "حول", "بدل", "switch", "change", "set", "اعمل", "خليها", "تكلم", "كلمني") || solo)) return mk("language", 0.85, { value: c.has("انجليزي", "english", "انجليزى") ? "en" : "ar" });
  if (c.has(...V.theme)) {
    return mk("theme", 0.82, { query: extractQuery(n, ["ثيم", "غير", "theme", "خلي", "حط", "اعمل", "set", "change", "مظهر"]) });
  }
  if (c.has(...V.palette) && c.has("غير", "خلي", "حط", "اعمل", "set", "change", "الوان", "اللون", "لون", "color", "palette", "ميكس")) {
    return mk("palette", 0.8, { query: extractQuery(n, ["لون", "الوان", "اللون", "غير", "color", "change", "set", "خلي", "حط", "ال"]), value: c.has("غامق", "داكن", "dark") ? "dark" : c.has("فاتح", "light") ? "light" : undefined });
  }

  // إعدادات / تنقل
  if (c.has("اعدادات", "الاعدادات", "settings", "ضبط", "تفضيلات", "preferences", "الاعدادات الخطره", "danger")) {
    const tab = TABS.find(([, ws]) => ws.some((w) => c.has(norm(w))))?.[0];
    return mk("open_settings", 0.85, { field: c.has("خطره", "خطر", "danger") ? "danger" : c.has("ثيم", "مظهر", "theme") ? "appearance" : undefined, tab });
  }
  if (c.has(...V.open) && !c.has(...V.play)) {
    const tab = TABS.find(([, ws]) => ws.some((w) => c.has(norm(w))))?.[0];
    if (tab) return mk("navigate", 0.88, { tab });
  }
  const tabOnly = TABS.find(([, ws]) => ws.some((w) => norm(w) === n || n === "صفحه " + norm(w)));
  if (tabOnly) return mk("navigate", 0.8, { tab: tabOnly[0] });

  // إحصاءات / مساعدة / شرح
  if (c.has(...V.stats) && c.has("اغنيه", "اغاني", "ملف", "ملفات", "فيديو", "صور", "songs", "files", "videos", "images", "tracks", "عندي", "have", "in my library", "مكتبتي")) return mk("stats", 0.85, { query: n });
  if (c.has("ايه الي تقدر", "تقدر تعمل ايه", "what can you do", "help", "ساعدني", "مساعده", "امكانياتك", "اوامرك", "commands", "قدراتك", "تعمل ايه")) return mk("help", 0.85);
  if (c.has(...V.explain) && !c.has(...V.play)) return mk("explain", 0.75, { query: extractQuery(n, ["اشرح", "explain", "ازاي", "يعني", "ايه", "what", "is", "how"]) });

  // فيديو
  if (c.has(...V.video) && !c.has(...V.play, ...V.search) && c.has("غير", "خلي", "فعل", "اقفل", "اوقف", "ظبط", "set", "toggle", "turn", "اضبط", "شغل", "rotate", "دوّر", "دور")) {
    return mk("video_op", 0.75, { mode: c.has("ترجمه", "subtitle", "subtitles") ? "subtitles" : c.has("سطوع", "brightness") ? "brightness" : c.has("rotate", "دوران", "دوّر", "دور") ? "rotate" : c.has("pip", "عائمه") ? "pip" : c.has("ملء", "fullscreen") ? "fullscreen" : "aspect", percent: firstNumber(n), value: n });
  }

  // بحث
  if (c.has(...V.search) && !c.has(...V.play)) return mk("search", 0.8, { query: extractQuery(n, ["ابحث", "دور", "search", "find", "فين", "where", "عن", "about"]) });

  // إيقاف صريح قبل التشغيل (لأن «تشغيل» كلمة مشتركة)
  if (c.has(...V.pause) && !c.has("شغل", "اشغل", "شغلي", "play", "سمعني", "اسمع", "اعزف", "عزف", "هات") && nonStop.length <= 5 && !c.has(...V.timer, "بعد", "after")) return mk("pause", 0.88);

  // تشغيل (الأهم)
  const playVerb = c.has(...V.play) || (c.has("حط", "حطلي", "حطي", "put") && c.has(...MEDIA_NOUNS) && !isPl);
  if (playVerb || (c.has(...MEDIA_NOUNS) && c.has("ل", "by", "من", "from") && !c.has(...V.add))) {
    if (c.has("تاني", "تانى", "again") && !extractQuery(n)) return mk("play", 0.7, { pronoun: true, query: "" });
    let marker: Slots["marker"] = null;
    if (c.has(...V.album)) marker = "album";
    else if (c.has(...V.artist) || /(^| )(ل|ل ?ـ|by|من|for|لل)(?=[\p{L}]| )/u.test(n) && /(^| )(لل?\p{L}+|by )/u.test(n)) marker = "artist";
    else if (isPl) marker = "playlist";
    else if (c.has(...V.folder)) marker = "folder";
    const anyHit = c.has(...ANY_WORDS.map(norm)) && (c.has("اغنيه", "اغاني", "حاجه", "حاجات", "song", "music", "something", "anything", "فيديو", "video", "اي", "ايه", "any", "random", "عشوائيه", "اى")) && !extractQuery(n, ["اي", "ايه", "any", "random", "عشوائيه", "اى"]);
    const anyCat = c.has("فيديو", "video", "فلم", "فيلم", "movie") ? "video" : c.has("صوره", "صور", "image", "photo") ? "image" : c.has("كتاب", "مستند", "pdf", "document") ? "document" : "audio";
    let query = extractQuery(n, ["شغل", "play", "اغنيه", "اغاني", "حط", "هات", "اسمع", ...(marker === "album" ? ["البوم", "album"] : [])]);
    // «لفيروز» → «فيروز»
    query = query.replace(/(^| )ل(?=[\p{L}]{3,})/u, "$1").replace(/(^| )لل(?=[\p{L}]{3,})/u, "$1ال");
    const cleanedAny = query.replace(/\b(اي|ايه|any|اى)\b/g, "").trim();
    if (anyHit || (!cleanedAny && c.has(...ANY_WORDS.map(norm)))) return mk("play", 0.9, { any: true, mode: anyCat });
    // «شغل حاجة لفيروز»
    const generic = /^(حاجه|حاجات|اغنيه|اغاني|something|anything|اي حاجه|اى حاجه)\b/;
    query = query.replace(generic, "").trim();
    return mk("play", 0.85, { query, marker, pronoun: !query && PR, any: !query && c.has("حاجه", "something", "anything") ? true : undefined, mode: anyCat });
  }
  if (c.has(...V.pause)) return mk("pause", 0.85);
  if (c.has(...V.resume)) return mk("resume", 0.85);

  // رسالة تحتوي اسم فقط → غالباً تشغيل/اختيار
  if (nonStop.length >= 1 && nonStop.length <= 5) return mk("unknown", 0.3, { query: nonStop.join(" ") });
  return mk("unknown", 0.1, { query: nonStop.join(" ") });
}

export interface Analysis {
  clauses: Clause[];
  dialect: Dialect;
  raw: string;
}

export function analyze(text: string): Analysis {
  const dialect = detectDialect(text);
  const parts = splitClauses(text);
  const reorder = /(?:خلي|حط|اعمل|make|put|move).{0,40}(?:الاول|first|الاخر|اخر).{0,40}(?:وبعدها|بعدها|وبعده|بعده|after|then)/.test(norm(text));
  let clauses = reorder ? [classifyClause(text)] : parts.map(classifyClause);
  if (reorder) {
    const n = norm(text);
    const segs = n.split(/\s+(?:وبعدها|وبعده|بعدها|بعده|وبعد كده|then|after that|and then|بعد كده|وبعدين)\s+/);
    clauses = [{ ...clauses[0], intent: "pl_reorder", confidence: 0.85, slots: { order: segs.map((x) => extractQuery(x, ["خلي", "الاول", "اول", "first", "make", "put", "حط", "دي", "ده", "الاخر", "اخر"])).filter(Boolean), pronoun: true } }];
  }
  // «لا، قصدي التاني» / «ايوه شغلها»: كلمة الإيجاب/السلب التمهيدية لا تُعدّ أمراً مستقلاً
  if (clauses.length > 1 && (clauses[0].intent === "deny" || clauses[0].intent === "affirm") && clauses[1].intent !== "unknown") clauses = clauses.slice(1);
  return { clauses, dialect, raw: text };
}

export { ORDINALS, ANY_WORDS, PRONOUNS, TABS };
