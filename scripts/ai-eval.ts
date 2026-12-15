// @ts-nocheck
// تقييم آلي لمحرك الفهم: يولّد آلاف الصياغات (فصحى/مصري/إنجليزي/مختلط، حشو، أخطاء إملائية) ويقيس دقة النوايا.
import { analyze, type IntentName } from "../src/lib/ai/nlu.ts";

const fill = ["", "بقولك ", "بص يعم ", "يسطا ", "لو سمحت ", "طيب ", "ممكن ", "يا باشا ", "please ", "hey ", "عايز ", "عاوز "];
const tail = ["", " كده", " بقى", " لو سمحت", " دلوقتي", " please", " يا باشا"];
const names = ["فيروز", "ام كلثوم", "عمرو دياب", "Adele", "ابو يوسف", "Imagine", "Shape of You", "تامر حسني"];
type Case = { make: (n: string) => string[]; intent: IntentName; needsName?: boolean };
const cases: Case[] = [
  { intent: "play", needsName: true, make: (n) => [`شغل ${n}`, `شغللي ${n}`, `شغل اغنية ${n}`, `هات ${n}`, `شغل حاجة ل${n}`, `play ${n}`, `play something by ${n}`, `put on ${n}`, `سمعني ${n}`] },
  { intent: "play", make: () => ["شغل اي اغنية", "شغل أي أغنية", "play any song", "play something", "شغل حاجه", "شغل اي حاجة"] },
  { intent: "pause", make: () => ["وقف", "وقف الاغنية", "pause", "stop the music", "استنى", "اوقف التشغيل", "وقفها"] },
  { intent: "resume", make: () => ["كمل", "كملها", "resume", "continue playing", "استمر"] },
  { intent: "next", make: () => ["التالي", "next", "next song", "عدي", "الاغنية اللي بعدها", "skip"] },
  { intent: "prev", make: () => ["السابق", "previous", "previous song", "ارجع للاغنيه اللي فاتت", "الاغنية اللي قبلها"] },
  { intent: "seek", make: () => ["قدم 10 ثواني", "قدم دقيقة", "رجع 15 ثانية", "ارجع 30 ثانيه", "skip forward 20 seconds", "go back 10 seconds", "رجع نص دقيقة", "قدمها دقيقتين"] },
  { intent: "volume_delta", make: () => ["ارفع الصوت", "وطي الصوت", "علي الصوت", "volume up", "turn the volume down", "زود الصوت", "قلل الصوت", "louder"] },
  { intent: "volume_set", make: () => ["خلي الصوت 30%", "الصوت 50 في المية", "set volume to 40%", "اضبط الصوت على 80%", "volume 20%"] },
  { intent: "mute", make: () => ["اكتم الصوت", "mute", "كتم"] },
  { intent: "repeat", make: () => ["خليها تكرر", "كرر الاغنية", "repeat", "repeat this song", "loop it", "كررها", "تكرار الكل"] },
  { intent: "shuffle", make: () => ["خليها عشوائي", "shuffle", "تشغيل عشوائي", "اخلط الترتيب", "shuffle on"] },
  { intent: "timer_set", make: () => ["اقفل بعد 20 دقيقة", "مؤقت نوم 30 دقيقة", "sleep timer 15 minutes", "وقف بعد ساعة", "stop after 10 minutes", "تايمر 45 دقيقة"] },
  { intent: "timer_cancel", make: () => ["الغي المؤقت", "cancel the timer", "الغي مؤقت النوم"] },
  { intent: "pl_create", make: () => ["اعمل قائمة تشغيل اسمها سهر", "انشئ قايمة اسمها رياضة", "create a playlist called Road Trip", "اعمل بلاي ليست اسمها جيم", "make a new playlist named Chill"] },
  { intent: "pl_play", make: () => ["شغل قائمة التشغيل دي", "شغل القايمة", "play the playlist"] },
  { intent: "pl_remove", make: () => ["شيل الأغنية دي من القائمة", "شيل دي من القايمة", "remove this from the playlist"] },
  { intent: "rename_file", make: () => ["عدل الملف بتاع أ لاسم ب", "غير اسم الملف بتاع ابو يوسف لاسم يوسف", "rename the file Imagine to Dream"] },
  { intent: "set_artist", make: () => ["غير اسم الفنان لعمرو دياب", "غير الفنان لفيروز", "change the artist to Adele"] },
  { intent: "set_album", make: () => ["غير الالبوم لحنين", "غير اسم الألبوم لـ حنين", "change the album to Hope"] },
  { intent: "set_cover", make: () => ["غير الغلاف", "غير غلاف الاغنية دي", "change the cover", "عايز اغير الغلاف"] },
  { intent: "delete_file", make: () => ["احذف الاغنية دي", "امسح الملف ده", "delete this song", "امسح دي"] },
  { intent: "restore_last", make: () => ["رجع اللي مسحته", "رجع اخر حاجة مسحتها", "restore what i deleted", "استرجع اللي حذفته"] },
  { intent: "undo", make: () => ["خلاص متعملش كده", "تراجع", "undo", "ماتعملش كده", "don't do that"] },
  { intent: "correct", make: () => ["لا، قصدي التاني", "لا قصدي التانيه", "no, I meant the second one", "لا غيره"] },
  { intent: "navigate", make: () => ["افتح المفضلة", "افتح الفيديوهات", "open the albums", "روح للمجلدات", "وريني الصور", "go to storage", "افتح المحذوفات"] },
  { intent: "open_settings", make: () => ["افتح الاعدادات", "open settings", "الاعدادات"] },
  { intent: "theme", make: () => ["غير الثيم لملكي", "غير الثيم", "change the theme to glass", "خلي المظهر سينمائي"] },
  { intent: "language", make: () => ["غير اللغة لانجليزي", "switch language to english", "خلي اللغة عربي"] },
  { intent: "fav_add", make: () => ["ضيفها للمفضلة", "حطها في المفضلة", "add to favorites", "add this to favorites"] },
  { intent: "folder_create", make: () => ["اعمل مجلد جديد اسمه رحلات", "create a folder named Trips", "انشئ فولدر اسمه شغل"] },
  { intent: "stats", make: () => ["كام اغنية عندي", "how many songs do i have", "كام ملف عندي"] },
  { intent: "help", make: () => ["تقدر تعمل ايه", "what can you do", "ساعدني", "help"] },
  { intent: "thinking_mode", make: () => ["فعل وضع التفكير", "turn on thinking mode", "اقفل وضع التفكير"] },
  { intent: "diagnose", make: () => ["اشرح الخطأ 111203", "explain error 104203", "الخطأ 111299 ايه ده"] },
  { intent: "greet", make: () => ["اهلا", "hello", "ازيك", "السلام عليكم", "hi"] },
  { intent: "thanks", make: () => ["شكرا", "thanks", "تسلم ايدك", "thank you"] },
];
let total = 0, ok = 0;
const per: Record<string, [number, number]> = {};
const fails: string[] = [];
const typos = (s: string) => (s.length > 6 ? s.slice(0, 3) + s.slice(4) : s);
for (const c of cases) {
  const bases = c.needsName ? names.flatMap((n) => c.make(n)) : c.make("");
  for (const b of bases) for (const f of fill) for (const t of tail) {
    for (const variant of [f + b + t, typos(f + b + t)]) {
      const a = analyze(variant);
      const got = a.clauses.map((x) => x.intent);
      const pass = got.includes(c.intent) || (c.intent === "seek" && got.includes("back_ambiguous") && false);
      total++; per[c.intent] = per[c.intent] ?? [0, 0]; per[c.intent][1]++;
      if (pass) { ok++; per[c.intent][0]++; } else if (fails.length < 25 && variant === f + b + t && !f && !t) fails.push(`${c.intent} <= "${variant}" got ${got.join(",")}`);
    }
  }
}
// أوامر مركبة
const comp: Array<[string, IntentName[]]> = [
  ["شغل فيروز وبعدين وطي الصوت", ["play", "volume_delta"]],
  ["وقف الاغنية وبعدين اقفل بعد 20 دقيقة", ["pause", "timer_set"]],
  ["play something by Adele then set volume to 40%", ["play", "volume_set"]],
  ["اعمل قائمة تشغيل اسمها سهر وحط فيها فيروز وام كلثوم", ["pl_create", "pl_add"]],
  ["اكتم الصوت وافتح الاعدادات", ["mute", "open_settings"]],
  ["شغل أي أغنية وخليها تكرر", ["play", "repeat"]],
];
let cOk = 0;
for (const [t, want] of comp) { const got = analyze(t).clauses.map((x) => x.intent); const p = want.every((w, i) => got[i] === w); if (p) cOk++; else console.log("COMPOUND FAIL:", t, got.join(",")); }
console.log(JSON.stringify({ totalPhrasings: total, correct: ok, accuracy: +(ok / total * 100).toFixed(1), compound: `${cOk}/${comp.length}` }));
for (const [k, [a, b]] of Object.entries(per).sort((x, y) => x[1][0] / x[1][1] - y[1][0] / y[1][1]).slice(0, 8)) console.log(`  ${k}: ${(a / b * 100).toFixed(0)}% (${a}/${b})`);
fails.slice(0, 12).forEach((f) => console.log("  fail:", f));
