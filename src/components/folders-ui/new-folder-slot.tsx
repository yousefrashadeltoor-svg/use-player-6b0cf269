"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";

interface NewFolderSlotProps {
  title: string;
  subtitle: string;
  hoverText: string;
  onClick?: () => void;
}

export function NewFolderSlot({ title, subtitle, hoverText, onClick }: NewFolderSlotProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [displayedText, setDisplayedText] = useState("");
  const [isTypingComplete, setIsTypingComplete] = useState(false);

  useEffect(() => {
    if (isHovered) {
      setDisplayedText("");
      setIsTypingComplete(false);
      let currentIndex = 0;
      const interval = setInterval(() => {
        if (currentIndex <= hoverText.length) {
          setDisplayedText(hoverText.slice(0, currentIndex));
          currentIndex++;
        } else {
          clearInterval(interval);
          setIsTypingComplete(true);
        }
      }, 45);
      return () => clearInterval(interval);
    } else {
      setDisplayedText("");
      setIsTypingComplete(false);
    }
  }, [isHovered, hoverText]);

  return (
    <button
      type="button"
      className="group relative w-full max-w-[296px] mx-auto block cursor-pointer text-start focus:outline-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onClick}
    >
      <div
        className="relative w-full transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
        style={{ perspective: "1200px" }}
      >
        {/* Hover typewriter prompt from Folders UI */}
        <div
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-start gap-2 px-6 pt-10 transition-opacity duration-300"
          style={{ opacity: isHovered ? 1 : 0.45 }}
        >
          <Plus className="h-6 w-6 text-white/50 transition-transform duration-300 group-hover:scale-110 group-hover:text-white/80" />
          <p className="text-xs text-white/60 font-mono text-center min-h-[20px]">
            {isHovered ? displayedText : ""}
            {isHovered && (
              <span
                className={`inline-block w-[2px] h-[13px] bg-white/60 mx-0.5 align-text-bottom ${
                  isTypingComplete ? "animate-blink" : ""
                }`}
              />
            )}
          </p>
        </div>

        {/* Dashed back panel */}
        <div
          className="relative z-0 rounded-2xl transition-all duration-500"
          style={{
            height: "220px",
            transformStyle: "preserve-3d",
            transformOrigin: "center bottom",
            transform: isHovered ? "rotateX(15deg)" : "rotateX(0deg)",
            background: "#1b1b1b",
            border: "1px dashed rgba(255, 255, 255, 0.14)",
          }}
        />

        {/* Dashed front panel */}
        <div
          className="absolute bottom-0 left-0 right-0 z-10 rounded-2xl overflow-hidden transition-all duration-500"
          style={{
            background: "rgba(26, 26, 26, 0.85)",
            border: "1px dashed rgba(255, 255, 255, 0.14)",
            transformStyle: "preserve-3d",
            transformOrigin: "center bottom",
            transform: isHovered ? "rotateX(-25deg)" : "rotateX(0deg)",
          }}
        >
          <div className="relative py-3.5 px-4">
            <h3 className="font-semibold text-white/75 text-[15px] leading-snug min-h-[2.5rem] transition-colors duration-300 group-hover:text-white">
              {title}
            </h3>
          </div>
          <div className="relative h-[46px]">
            <div className="absolute inset-x-0 top-0 h-[1px] border-t border-dashed border-white/[0.08]" />
            <div className="absolute inset-0 flex items-center justify-between px-4">
              <span className="text-[12.5px] text-white/45 transition-colors duration-300 group-hover:text-white/70">
                {subtitle}
              </span>
            </div>
          </div>
        </div>
      </div>
    </button>
  );
}
