import type { ConnectionState } from "@/hooks/usePartyChannel";
import { cn } from "@/lib/cn";

export function ConnectionPill({ state }: { state: ConnectionState }) {
  const map = {
    live: { label: "Live", cls: "bg-mint/15 text-mint", dot: "bg-mint animate-pulse" },
    connecting: { label: "Connecting…", cls: "bg-white/10 text-vanilla/80", dot: "bg-vanilla/60" },
    reconnecting: { label: "Reconnecting…", cls: "bg-mango/15 text-mango", dot: "bg-mango animate-pulse" },
  }[state];
  return (
    <span role="status" className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold", map.cls)}>
      <span aria-hidden className={cn("size-2 rounded-full", map.dot)} />
      {map.label}
    </span>
  );
}
