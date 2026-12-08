import { cn } from "@/lib/cn";

type Props = { value: number; max: number; label: string; valueText: string };

/** Budget bar: mint → amber at ≥85% → red when over. State is also spelled out in text. */
export function BudgetBar({ value, max, label, valueText }: Props) {
  const ratio = max > 0 ? value / max : 0;
  const pct = Math.min(100, Math.round(ratio * 100));
  const state = ratio > 1 ? "over" : ratio >= 0.85 ? "near" : "ok";
  return (
    <div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
        className="h-6 w-full overflow-hidden rounded-full bg-night-3 ring-2 ring-white/10"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width,background-color] duration-500 ease-out",
            state === "ok" && "bg-mint",
            state === "near" && "bg-mango",
            state === "over" && "bg-cherry",
            state === "over" && "bg-[repeating-linear-gradient(45deg,var(--color-cherry)_0_12px,#e04454_12px_24px)]",
          )}
          style={{ width: `${Math.max(pct, value > 0 ? 4 : 0)}%` }}
        />
      </div>
    </div>
  );
}
