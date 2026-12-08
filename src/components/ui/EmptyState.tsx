import type { ReactNode } from "react";

export function EmptyState({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-vanilla/20 px-6 py-10 text-center">
      <div aria-hidden className="animate-bob text-6xl">
        {emoji}
      </div>
      <h3 className="text-xl font-semibold text-vanilla">{title}</h3>
      {children ? <div className="max-w-sm text-vanilla/75">{children}</div> : null}
    </div>
  );
}
