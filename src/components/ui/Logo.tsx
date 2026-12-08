import Link from "next/link";
import { cn } from "@/lib/cn";

export function Logo({ size = "md", href = "/", compact = false }: { size?: "md" | "lg"; href?: string | null; compact?: boolean }) {
  const inner = (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap font-display font-bold", size === "lg" ? "text-5xl sm:text-6xl" : "text-2xl")}>
      <span aria-hidden className={cn("inline-block animate-wiggle", size === "lg" ? "text-6xl sm:text-7xl" : "text-3xl")}>
        🍦
      </span>
      <span className={compact ? "hidden sm:inline" : undefined}>
        <span className="text-strawberry">Scoop</span>
        <span className="text-vanilla">-</span>
        <span className="text-mint">Run</span>
      </span>
    </span>
  );
  return href ? (
    <Link href={href} className="rounded-xl" aria-label="Scoop-Run home">
      {inner}
    </Link>
  ) : (
    inner
  );
}
