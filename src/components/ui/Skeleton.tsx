import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton", className)} />;
}

/** Generic full-screen loading skeleton used as a Suspense fallback. */
export function ScreenSkeleton({ label = "Loading…" }: { label?: string }) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 sm:p-6" aria-busy="true">
      <span className="sr-only" role="status">
        {label}
      </span>
      <Skeleton className="h-14 w-2/3 max-w-sm" />
      <Skeleton className="h-6 w-1/2 max-w-xs" />
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/5] rounded-[var(--radius-card)]" />
        ))}
      </div>
    </main>
  );
}
