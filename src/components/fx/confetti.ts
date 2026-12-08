"use client";

import confetti from "canvas-confetti";

const COLORS = ["#ff8fb8", "#7ee6c5", "#fff5dc", "#9aa8ff", "#ffc95e", "#a7765c"];

/** Short celebratory burst. Disabled automatically under prefers-reduced-motion. */
export function celebrate() {
  const base = { disableForReducedMotion: true, colors: COLORS, ticks: 180, scalar: 1.1 } as const;
  void confetti({ ...base, particleCount: 90, spread: 75, origin: { y: 0.7 } });
  setTimeout(() => {
    void confetti({ ...base, particleCount: 50, angle: 60, spread: 60, origin: { x: 0, y: 0.75 } });
    void confetti({ ...base, particleCount: 50, angle: 120, spread: 60, origin: { x: 1, y: 0.75 } });
  }, 180);
}
