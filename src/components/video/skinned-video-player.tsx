"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMediaStore } from "@/store/use-media-store";
import { usePrefs } from "@/lib/prefs";
import { VIDEO_SKINS } from "@/lib/themes";
import { buildSkinDoc, loadSkinHtml } from "@/lib/skin-loader";
import type { MediaFileItem } from "@/lib/types";

/**
 * يعرض قوالب مشغل الفيديو المرجعية (CineFrame / Frame / VidLux) بشكلها الأصلي الحرفي،
 * بينما يوفّر التطبيق مصدر الفيديو (الشكل من القالب، والبيانات من مكتبتك).
 */
export function SkinnedVideoPlayer({ video, skinId, preview = false }: { video?: MediaFileItem | null; skinId?: string; preview?: boolean }) {
  const prefSkin = usePrefs((p) => p.videoSkin);
  const def = VIDEO_SKINS.find((s) => s.id === (skinId ?? prefSkin));
  const resolveMediaUrl = useMediaStore((s) => s.resolveMediaUrl);
  const updatePlayback = useMediaStore((s) => s.updatePlayback);
  const [doc, setDoc] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const lastSave = useRef(0);

  useEffect(() => {
    let dead = false;
    (async () => {
      if (!def || !def.file) return;
      try {
        const [html, url] = await Promise.all([loadSkinHtml(def.file), video && !preview ? resolveMediaUrl(video) : Promise.resolve(null)]);
        if (dead) return;
        setDoc(buildSkinDoc(html, url, { title: video?.title, startAt: video?.lastPositionSec, preview }));
      } catch (e) {
        if (!dead) setErr(e instanceof Error ? e.message : "skin error");
      }
    })();
    return () => {
      dead = true;
    };
  }, [def, video, preview, resolveMediaUrl]);

  useEffect(() => {
    if (preview || !video) return;
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { up?: string; t?: number; d?: number } | null;
      if (!d || !d.up) return;
      if (d.up === "play") updatePlayback({ isPlaying: false }, true); // أوقف الموسيقى عند بدء الفيديو
      if (d.up === "time" && Date.now() - lastSave.current > 5000 && d.t) {
        lastSave.current = Date.now();
        void fetch(`/api/media/${encodeURIComponent(video.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lastPositionSec: d.t }) });
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [video, preview, updatePlayback]);

  const frame = useMemo(
    () =>
      doc ? (
        <iframe
          title={def?.ar ?? "video skin"}
          srcDoc={doc}
          sandbox="allow-scripts allow-same-origin allow-presentation allow-pointer-lock"
          allow="fullscreen; picture-in-picture; autoplay"
          allowFullScreen
          loading={preview ? "lazy" : "eager"}
          className="h-full w-full border-0 bg-black"
          style={preview ? { pointerEvents: "none" } : undefined}
        />
      ) : null,
    [doc, def, preview]
  );

  if (err) return <div className="flex h-full min-h-[200px] items-center justify-center p-4 text-xs text-red-300">{err}</div>;
  if (!doc) return <div className="flex h-full min-h-[200px] items-center justify-center text-xs text-white/40">…</div>;
  return preview ? <div className="h-full w-full">{frame}</div> : <div className="aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black md:min-h-[420px]">{frame}</div>;
}
