"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { cn } from "@/lib/cn";
import { Logo } from "@/components/ui/Logo";

const LINKS = [
  { href: "/host", label: "Parties", emoji: "🎉" },
  { href: "/host/menu", label: "Menu", emoji: "🍨" },
] as const;

export function HostNav() {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await supabaseBrowser().auth.signOut();
    router.replace("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-night/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4">
        <Logo href="/host" compact />
        <nav aria-label="Host" className="ml-auto flex items-center gap-1">
          {LINKS.map((l) => {
            const active = l.href === "/host" ? pathname === "/host" || pathname.startsWith("/host/party") : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center gap-1.5 rounded-2xl px-3 font-display font-medium transition-colors",
                  active ? "bg-vanilla text-ink" : "text-vanilla/85 hover:bg-white/10",
                )}
              >
                <span aria-hidden>{l.emoji}</span>
                <span>{l.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-12 items-center whitespace-nowrap rounded-2xl px-3 text-sm font-bold text-vanilla/70 hover:bg-white/10 hover:text-vanilla"
          >
            Sign out
          </button>
        </nav>
      </div>
    </header>
  );
}
