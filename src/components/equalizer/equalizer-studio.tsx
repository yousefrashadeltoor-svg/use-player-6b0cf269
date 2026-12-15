"use client";

import React from "react";
import { RotateCcw, Sliders, Sparkles, Volume2 } from "lucide-react";
import { useMediaStore } from "@/store/use-media-store";
import { EQ_LABELS, EQ_PRESETS } from "@/lib/utils";
import { AudioVisualizer } from "@/components/music-player/audio-visualizer";

export function EqualizerStudio({ compact = false }: { compact?: boolean }) {
  const { playback, updatePlayback, applyEqPreset } = useMediaStore();
  const isAr = playback.language === "ar";

  const setBand = (index: number, value: number) => {
    const next = [...playback.eqBands];
    next[index] = value;
    updatePlayback({ eqEnabled: true, eqPreset: "custom", eqBands: next });
  };

  // Build smooth SVG frequency response polyline
  const svgPoints = playback.eqBands
    .map((gain, idx) => {
      const x = (idx / (playback.eqBands.length - 1)) * 100;
      const y = 50 - (gain / 12) * 42;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className={`space-y-5 ${compact ? "p-3 overflow-y-auto h-full scrollbar-thin" : ""}`}>
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Sliders className="h-5 w-5 text-sky-400" />
              {isAr ? "استوديو المعادل الصوتي (10 نطاقات DSP)" : "10-Band Equalizer & DSP Studio"}
            </h1>
            <p className="text-xs text-white/55 mt-0.5">
              {isAr
                ? "معالجة صوتية حقيقية عبر Web Audio API مع تضخيم حتى 200% وصدى وصوت محيطي 3D"
                : "Real-time Web Audio API DSP with 200% Booster, Reverb & 3D Surround"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updatePlayback({ eqEnabled: !playback.eqEnabled }, true)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                playback.eqEnabled ? "bg-sky-500 text-white" : "bg-white/10 text-white/70"
              }`}
            >
              {playback.eqEnabled ? (isAr ? "المعادل: مفعّل" : "EQ: ON") : (isAr ? "المعادل: متوقف" : "EQ: OFF")}
            </button>
            <button
              type="button"
              onClick={() => {
                updatePlayback(
                  {
                    eqEnabled: true,
                    eqPreset: "normal",
                    eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                    bassBoost: 0,
                    trebleBoost: 0,
                    reverbLevel: 0,
                    virtualizer: 0,
                    balance: 0,
                    volumeBoost: 100,
                  },
                  true
                );
              }}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isAr ? "إعادة ضبط" : "Reset"}
            </button>
          </div>
        </div>
      )}

      {/* Presets */}
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(EQ_PRESETS).map(([key, preset]) => {
          const active = playback.eqPreset === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => applyEqPreset(key)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                active
                  ? "bg-white text-black shadow"
                  : "border border-white/10 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white"
              }`}
            >
              {isAr ? preset.labelAr : preset.labelEn}
            </button>
          );
        })}
      </div>

      {/* Live Frequency Curve + 10-band Sliders */}
      <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-4 sm:p-6 space-y-4">
        <div className="relative h-20 w-full rounded-xl bg-black/40 p-2 overflow-hidden border border-white/5">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
            <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.12)" strokeWidth="1" strokeDasharray="2 2" />
            <polyline
              fill="none"
              stroke={playback.eqEnabled ? "#38bdf8" : "rgba(255,255,255,0.25)"}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={svgPoints}
            />
          </svg>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-3" dir="ltr">
          {EQ_LABELS.map((label, i) => {
            const val = playback.eqBands[i] ?? 0;
            return (
              <div key={label} className="flex flex-col items-center gap-2">
                <span className="text-[10px] font-mono text-sky-300 tabular-nums">
                  {val > 0 ? `+${val}` : val}
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={val}
                  onChange={(e) => setBand(i, Number(e.target.value))}
                  className="studio-range h-28"
                  style={{
                    writingMode: "vertical-lr",
                    direction: "rtl",
                    width: "6px",
                    height: "120px",
                  }}
                />
                <span className="text-[10px] font-mono text-white/55">{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sound Effects & 200% Booster (Lark Player / Galaxy Music features) */}
      <div className={`grid gap-4 ${compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"}`}>
        {[
          {
            label: isAr ? "مضخم الصوت (Volume Booster 200%)" : "Volume Booster (up to 200%)",
            value: playback.volumeBoost,
            min: 100,
            max: 200,
            unit: "%",
            onChange: (v: number) => updatePlayback({ volumeBoost: v }),
            accent: "text-amber-300",
          },
          {
            label: isAr ? "تعزيز البيس (Bass Boost)" : "Bass Boost",
            value: playback.bassBoost,
            min: 0,
            max: 100,
            unit: "%",
            onChange: (v: number) => updatePlayback({ bassBoost: v, eqEnabled: true }),
            accent: "text-sky-300",
          },
          {
            label: isAr ? "حدة الصوت (Treble Boost)" : "Treble Boost",
            value: playback.trebleBoost,
            min: 0,
            max: 100,
            unit: "%",
            onChange: (v: number) => updatePlayback({ trebleBoost: v, eqEnabled: true }),
            accent: "text-emerald-300",
          },
          {
            label: isAr ? "الصدى القاعي (Reverb)" : "Room Reverb",
            value: playback.reverbLevel,
            min: 0,
            max: 100,
            unit: "%",
            onChange: (v: number) => updatePlayback({ reverbLevel: v, eqEnabled: true }),
            accent: "text-purple-300",
          },
          {
            label: isAr ? "صوت محيطي 3D (Virtualizer)" : "3D Surround Virtualizer",
            value: playback.virtualizer,
            min: 0,
            max: 100,
            unit: "%",
            onChange: (v: number) => updatePlayback({ virtualizer: v, eqEnabled: true }),
            accent: "text-pink-300",
          },
          {
            label: isAr ? "توازن القنوات (L / R Balance)" : "Stereo Balance (L / R)",
            value: Math.round(playback.balance * 100),
            min: -100,
            max: 100,
            unit: "%",
            onChange: (v: number) => updatePlayback({ balance: v / 100 }),
            accent: "text-white",
          },
        ].map((ctrl) => (
          <div key={ctrl.label} className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/85 font-medium">{ctrl.label}</span>
              <span className={`font-mono font-semibold tabular-nums ${ctrl.accent}`}>
                {ctrl.value}
                {ctrl.unit}
              </span>
            </div>
            <input
              type="range"
              min={ctrl.min}
              max={ctrl.max}
              value={ctrl.value}
              onChange={(e) => ctrl.onChange(Number(e.target.value))}
              className="w-full studio-range"
              dir="ltr"
            />
          </div>
        ))}
      </div>

      {!compact && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-white/75">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Volume2 className="h-4 w-4 text-sky-400" />
                {isAr ? "محلل الطيف الصوتي الحي" : "Live Spectrum Analyser"}
              </span>
              <button
                type="button"
                onClick={() => updatePlayback({ edgeLighting: !playback.edgeLighting }, true)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ${
                  playback.edgeLighting ? "bg-sky-500/25 text-sky-200" : "bg-white/10 text-white/60"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {isAr ? "إضاءة الحواف" : "Edge Lighting"}
              </button>
            </div>
            <AudioVisualizer isPlaying={playback.isPlaying} accentColor="#38bdf8" height={68} />
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#1c1c1e] p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/85 font-medium">
                {isAr ? "تداخل الانتقال بين المقاطع (Crossfade)" : "Crossfade Duration"}
              </span>
              <span className="font-mono text-sky-300">{playback.crossfadeSec}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              value={playback.crossfadeSec}
              onChange={(e) => updatePlayback({ crossfadeSec: Number(e.target.value) })}
              className="w-full studio-range"
              dir="ltr"
            />
            <p className="text-[11px] text-white/45">
              {isAr
                ? "يتم حفظ جميع إعدادات المعادل والصوت تلقائياً في قاعدة البيانات لتبقى ثابتة بعد إعادة التشغيل."
                : "All EQ & DSP settings automatically persist in PostgreSQL across sessions."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
