"use client";

import { useEffect, useState } from "react";

export function FullpageLoader() {
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    const timer = setInterval(() => {
      setProgress((p) => (p >= 92 ? 92 : p + (100 - p) * 0.18));
    }, 60);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0d0d0d]">
      <div className="flex flex-col items-center">
        <div className="relative mb-6 w-11 h-[76px] bg-white/5 border border-white/15 overflow-hidden rounded-md">
          <div
            className="absolute left-0 right-0 h-[1.5px] bg-white/90 shadow-[0_0_10px_rgba(255,255,255,0.65)] transition-all duration-150"
            style={{ top: `${progress}%` }}
          />
          <div
            className="absolute inset-x-0 top-0 bg-gradient-to-t from-white/15 to-transparent transition-all duration-150"
            style={{ height: `${progress}%` }}
          />
          <div className="absolute bottom-1.5 left-1.5 right-1.5 flex flex-col gap-1">
            <div className="h-[2px] w-full rounded bg-white/20" />
            <div className="h-[2px] w-2/3 rounded bg-white/15" />
          </div>
        </div>
        <p className="text-xs font-medium tracking-widest uppercase text-white/55">
          MusicBox OS · Polar.ai
        </p>
      </div>
    </div>
  );
}
