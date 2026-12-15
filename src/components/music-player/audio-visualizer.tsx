"use client";

import { useEffect, useRef } from "react";
import { audioDsp } from "@/lib/audio-engine";

interface AudioVisualizerProps {
  isPlaying: boolean;
  accentColor?: string;
  mode?: "bars" | "wave";
  height?: number;
}

export function AudioVisualizer({
  isPlaying,
  accentColor = "#38bdf8",
  mode = "bars",
  height = 54,
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const analyser = audioDsp.getAnalyser();
      const bars = 40;

      if (analyser && isPlaying) {
        const data = new Uint8Array(analyser.frequencyBinCount);
        if (mode === "wave") {
          analyser.getByteTimeDomainData(data);
          ctx.beginPath();
          ctx.lineWidth = 2;
          ctx.strokeStyle = accentColor;
          const slice = w / data.length;
          for (let i = 0; i < data.length; i++) {
            const v = data[i] / 128.0;
            const y = (v * h) / 2;
            if (i === 0) ctx.moveTo(0, y);
            else ctx.lineTo(i * slice, y);
          }
          ctx.stroke();
        } else {
          analyser.getByteFrequencyData(data);
          const step = Math.max(1, Math.floor((data.length * 0.72) / bars));
          const gap = 3;
          const barW = (w - gap * (bars - 1)) / bars;
          for (let i = 0; i < bars; i++) {
            const val = data[i * step] / 255;
            const bh = Math.max(3, val * (h - 4));
            const x = i * (barW + gap);
            const y = (h - bh) / 2;
            const grad = ctx.createLinearGradient(0, y, 0, y + bh);
            grad.addColorStop(0, "#ffffff");
            grad.addColorStop(1, accentColor);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, y, Math.max(2, barW), bh, 3);
            ctx.fill();
          }
        }
      } else {
        // Gentle idle breathing bars
        phase += 0.04;
        const gap = 3;
        const barW = (w - gap * (bars - 1)) / bars;
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        for (let i = 0; i < bars; i++) {
          const bh = 3 + (Math.sin(phase + i * 0.35) * 0.5 + 0.5) * 6;
          ctx.beginPath();
          ctx.roundRect(i * (barW + gap), (h - bh) / 2, Math.max(2, barW), bh, 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, accentColor, mode]);

  return (
    <canvas
      ref={canvasRef}
      width={360}
      height={height}
      className="w-full rounded-lg"
      style={{ height }}
    />
  );
}
