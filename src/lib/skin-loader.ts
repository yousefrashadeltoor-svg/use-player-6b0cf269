/**
 * تحميل قوالب مشغل الفيديو (ملفات HTML المرجعية الأصلية).
 * - على الموقع: تُجلب من /skins/video/** (وتُخزَّن مؤقتاً للعمل دون اتصال عبر Service Worker).
 * - داخل «USE PLAYER.html»: تكون مضمّنة داخل الملف نفسه عبر window.__SKIN_LOADERS__.
 */

type Loader = () => Promise<string>;
declare global {
  interface Window {
    __SKIN_LOADERS__?: Record<string, Loader>;
  }
}

const cache = new Map<string, string>();

export function assetUrl(path: string): string {
  if (typeof document === "undefined") return `/${path}`;
  return new URL(path, document.baseURI).href;
}

export async function loadSkinHtml(file: string): Promise<string> {
  const hit = cache.get(file);
  if (hit) return hit;
  let html = "";
  const embedded = typeof window !== "undefined" ? window.__SKIN_LOADERS__ : undefined;
  if (embedded) {
    const key = Object.keys(embedded).find((k) => k.endsWith(`/${file}`));
    if (key) html = await embedded[key]();
  }
  if (!html) {
    const res = await fetch(assetUrl(`skins/video/${file}`));
    if (!res.ok) throw new Error(`Skin ${file} unavailable (${res.status})`);
    html = await res.text();
  }
  cache.set(file, html);
  return html;
}

/** يحقن مصدر الفيديو في القالب (استخدام الشكل فقط ومحرك التطبيق يوفّر المصدر). */
export function buildSkinDoc(html: string, src: string | null, opts: { title?: string; startAt?: number; preview?: boolean }): string {
  const boot = `<script>(function(){
var SRC=${JSON.stringify(src || "")},T0=${opts.startAt || 0},PREVIEW=${opts.preview ? "true" : "false"};
function attach(v){if(v.__up)return;v.__up=1;v.removeAttribute('poster');
if(SRC){v.src=SRC;v.load();}
if(T0>0)v.addEventListener('loadedmetadata',function(){try{v.currentTime=T0}catch(e){}},{once:true});
v.addEventListener('timeupdate',function(){parent.postMessage({up:'time',t:v.currentTime,d:v.duration},'*')});
v.addEventListener('play',function(){parent.postMessage({up:'play'},'*')});
v.addEventListener('pause',function(){parent.postMessage({up:'pause'},'*')});
if(PREVIEW){v.muted=true;v.autoplay=false;}}
function scan(){var v=document.querySelector('video');if(v)attach(v);}
scan();new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});
${opts.title ? `document.addEventListener('DOMContentLoaded',function(){var t=document.getElementById('title')||document.querySelector('.video-title');if(t)t.textContent=${JSON.stringify(opts.title)};});` : ""}
})();</script>`;
  return html.includes("</body>") ? html.replace("</body>", `${boot}</body>`) : html + boot;
}
