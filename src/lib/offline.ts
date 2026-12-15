"use client";

import { useEffect, useState } from "react";

export const SW_CACHE_PREFIX = "use-player-";

/** تسجيل Service Worker على الموقع المستضاف فقط (لا يعمل على file://). */
export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (location.protocol !== "https:" && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return;
  window.addEventListener("load", () => {
    const swUrl = new URL("sw.js", document.baseURI);
    navigator.serviceWorker
      .register(swUrl.href, { scope: new URL("./", swUrl).pathname })
      .then((reg) => {
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          nw?.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              window.dispatchEvent(new CustomEvent("useplayer:sw-update"));
              nw.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });
      })
      .catch((e) => console.warn("SW registration failed", e));
  });
}

export interface OfflineState {
  online: boolean;
  ready: boolean;
  mode: "embedded" | "pwa" | "none";
  short: string;
  label: string;
  cachedEntries: number;
}

declare global {
  interface Window {
    __USE_PLAYER_EMBEDDED__?: boolean;
  }
}

export function useOfflineReadiness(): OfflineState {
  const [st, setSt] = useState<OfflineState>({ online: true, ready: false, mode: "none", short: "…", label: "", cachedEntries: 0 });
  useEffect(() => {
    let alive = true;
    const compute = async () => {
      const online = navigator.onLine;
      if (window.__USE_PLAYER_EMBEDDED__ || location.protocol === "file:") {
        if (alive) setSt({ online, ready: true, mode: "embedded", short: "محلي بالكامل", label: "نسخة HTML مستقلة — كل الموارد داخل الملف", cachedEntries: 0 });
        return;
      }
      let entries = 0;
      let ready = false;
      try {
        const names = (await caches.keys()).filter((n) => n.startsWith(SW_CACHE_PREFIX));
        for (const n of names) entries += (await (await caches.open(n)).keys()).length;
        ready = !!navigator.serviceWorker?.controller && entries > 3;
      } catch { /* ignore */ }
      if (alive) setSt({ online, ready, mode: ready ? "pwa" : "none", short: ready ? (online ? "جاهز دون اتصال" : "دون اتصال") : "يجهّز العمل دون اتصال…", label: ready ? `${entries} مورد محفوظ للعمل دون اتصال` : "لم تكتمل تهيئة العمل دون اتصال بعد", cachedEntries: entries });
    };
    void compute();
    const iv = setInterval(compute, 6000);
    window.addEventListener("online", compute);
    window.addEventListener("offline", compute);
    return () => { alive = false; clearInterval(iv); window.removeEventListener("online", compute); window.removeEventListener("offline", compute); };
  }, []);
  return st;
}
