"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Repeat, Scissors } from "lucide-react";
import { toast } from "sonner";
import { exportTrimmedWav } from "@/lib/audio-engine";
import { formatDuration } from "@/lib/utils";

interface WaveformTrimmerProps {
  audioUrl: string | null;
  title: string;
  durationSec: number;
  currentTimeSec: number;
  lang: "ar" | "en";
  onSeek: (sec: number) => void;
  onSetAbLoop: (start: number, end: number) => void;
}

export function WaveformTrimmer({
  audioUrl,
  title,
  durationSec,
  currentTimeSec,
  lang,
  onSeek,
  onSetAbLoop,
}: WaveformTrimmerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<{ destroy: () => void; setTime: (t: number) => void } | null>(null);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(Math.min(30, Math.max(5, Math.floor(durationSec || 30))));
  const [exporting, setExporting] = useState(false);
  const [ready, setReady] = useState(false);

  const isAr = lang === "ar";
  const maxDur = Math.max(1, durationSec || 60);

  useEffect(() => {
    setStartSec(0);
    setEndSec(Math.min(30, Math.max(1, Math.floor(durationSec || 30))));
  }, [audioUrl, durationSec]);

  useEffect(() => {
    if (!audioUrl || !containerRef.current) return;
    let cancelled = false;
    setReady(false);

    import("wavesurfer.js").then(({ default: WaveSurfer }) => {
      if (cancelled || !containerRef.current) return;
      wsRef.current?.destroy();
      const ws = WaveSurfer.create({
        container: containerRef.current,
        waveColor: "rgba(255,255,255,0.35)",
        progressColor: "#38bdf8",
        cursorColor: "#ffffff",
        barWidth: 2,
        barGap: 2,
        barRadius: 3,
        height: 86,
        interact: true,
        url: audioUrl,
      });
      ws.on("ready", () => {
        if (!cancelled) setReady(true);
      });
      ws.on("interaction", (newTime: number) => {
        onSeek(newTime);
      });
      wsRef.current = ws;
    });

    return () => {
      cancelled = true;
      wsRef.current?.destroy();
      wsRef.current = null;
    };
  }, [audioUrl, onSeek]);

  useEffect(() => {
    if (ready && wsRef.current && Number.isFinite(currentTimeSec)) {
      try {
        wsRef.current.setTime(currentTimeSec);
      } catch {
        // ignore
      }
    }
  }, [currentTimeSec, ready]);

  const handleExport = async () => {
    if (!audioUrl || endSec <= startSec) return;
    setExporting(true);
    try {
      const blob = await exportTrimmedWav(audioUrl, startSec, endSec);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title}_clip_${Math.round(startSec)}-${Math.round(endSec)}s.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      toast.success(isAr ? "تم قص المقطع وتصديره بصيغة WAV!" : "Exported trimmed WAV clip!");
    } catch {
      toast.error(isAr ? "تعذر قص هذا الملف الصوتي" : "Failed to trim audio segment");
    } finally {
      setExporting(false);
    }
  };

  if (!audioUrl) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-white/60">
        {isAr ? "شغّل مقطعاً صوتياً لعرض موجات WaveSurfer وقص النغمات" : "Play a track to inspect waveform & trim clips"}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-1">
      <div className="rounded-xl border border-white/15 bg-black/35 p-3">
        <div ref={containerRef} className="w-full min-h-[86px]" />
        {!ready && (
          <p className="text-center text-[11px] text-white/55 mt-1">
            {isAr ? "جارٍ تحليل الموجات الصوتية عبر WaveSurfer.js..." : "Decoding waveform via WaveSurfer.js..."}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-white/15 bg-white/5 p-3 space-y-3">
        <div className="flex items-center justify-between text-xs text-white/80">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Scissors className="h-3.5 w-3.5 text-sky-400" />
            {isAr ? "قص مقطع / نغمة وتكرار A-B" : "Clip / Ringtone Cutter & A-B Loop"}
          </span>
          <span className="font-mono text-[11px] text-white/65">
            {formatDuration(startSec)} → {formatDuration(endSec)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-white/60 mb-1">
              {isAr ? "البداية (A):" : "Start (A):"} {formatDuration(startSec)}
            </label>
            <input
              type="range"
              min={0}
              max={Math.max(0, endSec - 1)}
              step={0.5}
              value={startSec}
              onChange={(e) => setStartSec(Number(e.target.value))}
              className="w-full studio-range"
            />
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1">
              {isAr ? "النهاية (B):" : "End (B):"} {formatDuration(endSec)}
            </label>
            <input
              type="range"
              min={Math.min(maxDur, startSec + 1)}
              max={maxDur}
              step={0.5}
              value={endSec}
              onChange={(e) => setEndSec(Number(e.target.value))}
              className="w-full studio-range"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onSetAbLoop(startSec, endSec);
              toast.success(
                isAr
                  ? `تم تفعيل تكرار المقطع A-B (${formatDuration(startSec)} - ${formatDuration(endSec)})`
                  : `A-B Loop active (${formatDuration(startSec)} - ${formatDuration(endSec)})`
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-100 hover:bg-sky-500/30"
          >
            <Repeat className="h-3.5 w-3.5" />
            {isAr ? "تفعيل تكرار A-B" : "Set A-B Loop"}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-white/90 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting
              ? isAr ? "جارٍ التصدير..." : "Exporting..."
              : isAr ? "تصدير نغمة WAV" : "Export WAV Clip"}
          </button>
        </div>
      </div>
    </div>
  );
}
