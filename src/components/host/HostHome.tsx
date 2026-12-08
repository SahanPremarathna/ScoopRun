"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { formatMoney, sumMoney } from "@/lib/money";
import type { Tables } from "@/types/database";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toaster";
import { StatusBadge } from "./StatusBadge";

type Party = Tables<"parties">;

const dateFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export function HostHome() {
  const [parties, setParties] = useState<Party[] | null>(null);
  const [totals, setTotals] = useState<Record<string, { total: number; count: number }>>({});

  useEffect(() => {
    let alive = true;
    void (async () => {
      const supabase = supabaseBrowser();
      const { data, error } = await supabase.from("parties").select("*").order("created_at", { ascending: false }).limit(50);
      if (!alive) return;
      if (error) {
        toast("Couldn't load your parties", "error");
        setParties([]);
        return;
      }
      setParties(data);
      if (data.length === 0) return;
      const { data: lines } = await supabase
        .from("party_order_lines")
        .select("party_id, qty, line_total")
        .in(
          "party_id",
          data.map((p) => p.id),
        );
      if (!alive || !lines) return;
      const acc: Record<string, { total: number; count: number }> = {};
      for (const l of lines) {
        const t = (acc[l.party_id] ??= { total: 0, count: 0 });
        t.total = sumMoney([t.total, l.line_total]);
        t.count += l.qty;
      }
      setTotals(acc);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const active = parties?.filter((p) => p.status !== "closed") ?? [];
  const history = parties?.filter((p) => p.status === "closed") ?? [];

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-16 pt-8 sm:px-6">
      <section className="flex flex-col items-center gap-5 rounded-[32px] bg-night-2 px-6 py-10 text-center shadow-soft ring-1 ring-white/5">
        <div aria-hidden className="animate-bob text-7xl">
          🍦
        </div>
        <h1 className="text-3xl font-bold sm:text-4xl">Ice cream run time?</h1>
        <p className="max-w-md text-lg text-vanilla/80">Start a party, share the PIN, and let everyone pick from the photo menu.</p>
        <ButtonLink href="/host/new" size="xl">
          Start a Scoop Party 🎉
        </ButtonLink>
      </section>

      <section className="mt-10" aria-labelledby="active-h">
        <h2 id="active-h" className="text-2xl font-semibold">
          Happening now
        </h2>
        <div className="mt-3 flex flex-col gap-3">
          {parties === null ? (
            <Skeleton className="h-24" />
          ) : active.length === 0 ? (
            <p className="text-vanilla/70">No active parties.</p>
          ) : (
            active.map((p) => <PartyRow key={p.id} party={p} totals={totals[p.id]} />)
          )}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="history-h">
        <h2 id="history-h" className="text-2xl font-semibold">
          Party history
        </h2>
        <p className="text-vanilla/70">Open one to see what everyone had, or run it again.</p>
        <div className="mt-3 flex flex-col gap-3">
          {parties === null ? (
            <>
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </>
          ) : history.length === 0 ? (
            <EmptyState emoji="📜" title="No past parties yet">
              Finished parties land here, read-only, so you can do &quot;same as last time&quot;.
            </EmptyState>
          ) : (
            history.map((p) => <PartyRow key={p.id} party={p} totals={totals[p.id]} />)
          )}
        </div>
      </section>
    </main>
  );
}

function PartyRow({ party, totals }: { party: Party; totals?: { total: number; count: number } }) {
  return (
    <Link
      href={`/host/party/${party.id}`}
      className="group flex items-center gap-4 rounded-[var(--radius-card)] bg-vanilla p-4 text-ink shadow-chunky transition-transform hover:-translate-y-0.5"
    >
      <div aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl bg-strawberry-300 text-3xl">
        {party.status === "closed" ? "📜" : "🍨"}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate font-display text-lg font-semibold">{party.title || "Scoop Party"}</h3>
          <StatusBadge status={party.status} />
        </div>
        <p className="truncate text-sm text-ink-soft">
          {dateFmt.format(new Date(party.created_at))} · Sponsor: {party.sponsor_name}
          {party.status !== "closed" ? ` · PIN ${party.pin}` : ""}
        </p>
      </div>
      <div className="text-right">
        <div className="font-display text-lg font-semibold">{formatMoney(totals?.total ?? 0, party.currency)}</div>
        <div className="text-sm text-ink-soft">{totals?.count ?? 0} 🍦</div>
      </div>
    </Link>
  );
}
