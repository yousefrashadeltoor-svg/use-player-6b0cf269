"use client";

import { useEffect, useState } from "react";

interface SlotNumberProps {
  value: number;
  isSpinning?: boolean;
}

export function SlotNumber({ value, isSpinning = false }: SlotNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    if (value !== displayValue) {
      if (!isSpinning) {
        setDisplayValue(value);
        return;
      }
      setIsAnimating(true);
      const diff = value - displayValue;
      const steps = 5;
      const stepValue = diff / steps;
      let current = displayValue;
      let step = 0;
      const counter = setInterval(() => {
        step++;
        current += stepValue;
        setDisplayValue(Math.round(current));
        if (step >= steps) {
          clearInterval(counter);
          setDisplayValue(value);
          setTimeout(() => setIsAnimating(false), 50);
        }
      }, 40);
      return () => clearInterval(counter);
    }
  }, [isSpinning, value, displayValue]);

  return (
    <span
      className="inline-block text-[13px] font-semibold text-white/80 tabular-nums"
      style={{
        transition: "transform 150ms ease-out",
        transform: isAnimating ? "translateY(-1px)" : "translateY(0)",
      }}
    >
      {displayValue}
    </span>
  );
}
