import type { PartyStatus } from "@/types/database";
import { cn } from "@/lib/cn";

const MAP: Record<PartyStatus, { label: string; emoji: string; cls: string }> = {
  lobby: { label: "Lobby", emoji: "👋", cls: "bg-blueberry text-ink" },
  picking: { label: "Picking", emoji: "🍦", cls: "bg-mint text-ink" },
  locked: { label: "Locked", emoji: "🔒", cls: "bg-mango text-ink" },
  closed: { label: "Finished", emoji: "✅", cls: "bg-ink/10 text-ink" },
};

export function StatusBadge({ status, className }: { status: PartyStatus; className?: string }) {
  const s = MAP[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide", s.cls, className)}>
      <span aria-hidden>{s.emoji}</span>
      {s.label}
    </span>
  );
}
