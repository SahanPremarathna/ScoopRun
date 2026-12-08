"use client";

import { cn } from "@/lib/cn";

type Props = {
  value: number;
  onChange: (next: number) => void;
  label: string;
  max?: number;
  disableIncrement?: boolean;
  size?: "md" | "sm";
  tone?: "light" | "dark";
};

/** Big chunky − / + control with an accessible live value. */
export function QtyStepper({ value, onChange, label, max = 20, disableIncrement, size = "md", tone = "light" }: Props) {
  const btn = cn(
    "grid place-items-center rounded-full font-display font-bold transition-transform active:scale-90 disabled:opacity-40",
    size === "md" ? "size-12 text-2xl" : "size-11 text-xl",
    tone === "light" ? "bg-ink text-vanilla" : "bg-vanilla text-ink",
  );
  return (
    <div className="flex items-center gap-2" role="group" aria-label={`Quantity of ${label}`}>
      <button type="button" className={btn} onClick={() => onChange(Math.max(0, value - 1))} disabled={value <= 0} aria-label={`One less ${label}`}>
        −
      </button>
      <output
        key={value}
        aria-live="polite"
        className={cn(
          "min-w-8 animate-pop text-center font-display text-2xl font-bold tabular-nums",
          tone === "light" ? "text-ink" : "text-vanilla",
        )}
      >
        {value}
      </output>
      <button
        type="button"
        className={btn}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max || disableIncrement}
        aria-label={`One more ${label}`}
      >
        +
      </button>
    </div>
  );
}
