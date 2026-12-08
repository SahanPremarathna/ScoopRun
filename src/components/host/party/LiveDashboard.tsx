"use client";

import { useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { formatMoney } from "@/lib/money";
import { grandTotal, totalQty, type Line } from "@/lib/tally";
import { cn } from "@/lib/cn";
import type { HostPartyData } from "@/hooks/useHostParty";
import { EmptyState } from "@/components/ui/EmptyState";
import { ItemImage } from "@/components/ui/ItemImage";
import { BudgetSummary } from "./Lists";

type Mutate = (optimistic: (d: HostPartyData) => HostPartyData, request: () => PromiseLike<{ error: unknown }>) => Promise<boolean>;

export function LiveDashboard({ data, mutate, editable }: { data: HostPartyData; mutate: Mutate; editable: boolean }) {
  const { party, items, participants, people, lines } = data;
  const currency = party.currency;
  const total = grandTotal(lines);
  const [tab, setTab] = useState<"items" | "people">("items");

  const qtyByItem = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lines) m.set(l.party_item_id, (m.get(l.party_item_id) ?? 0) + l.qty);
    return m;
  }, [lines]);

  /* ---------- host edits ---------- */
  const supabase = supabaseBrowser();

  function toggleSoldOut(partyItemId: string, soldOut: boolean) {
    void mutate(
      (d) => ({ ...d, items: d.items.map((i) => (i.id === partyItemId ? { ...i, is_sold_out: soldOut } : i)) }),
      () => supabase.from("party_items").update({ is_sold_out: soldOut }).eq("id", partyItemId),
    );
  }

  function setLineQty(line: Line, qty: number) {
    if (qty <= 0) {
      void mutate(
        (d) => ({ ...d, lines: d.lines.filter((l) => l.id !== line.id) }),
        () => supabase.from("orders").delete().eq("id", line.id),
      );
    } else {
      void mutate(
        (d) => ({
          ...d,
          lines: d.lines.map((l) => (l.id === line.id ? { ...l, qty, line_total: Math.round(qty * l.unit_price * 100) / 100 } : l)),
        }),
        () => supabase.from("orders").update({ qty }).eq("id", line.id),
      );
    }
  }

  /* ---------- per-participant view ---------- */
  const groups = useMemo(
    () =>
      participants.map((p) => {
        const theirPeople = people.filter((pe) => pe.created_by_participant_id === p.id);
        const theirLines = lines.filter((l) => l.picked_by_participant_id === p.id || theirPeople.some((pe) => pe.id === l.person_id));
        return {
          participant: p,
          people: theirPeople.map((pe) => ({ person: pe, lines: theirLines.filter((l) => l.person_id === pe.id) })),
          qty: totalQty(theirLines),
        };
      }),
    [participants, people, lines],
  );
  const picked = groups.filter((g) => g.qty > 0).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
        <BudgetSummary total={total} budget={party.sponsor_budget} currency={currency} sponsor={party.sponsor_name} />
        <div className="grid grid-cols-3 gap-3 text-center">
          <Stat label="People" value={participants.length} />
          <Stat label="Picked" value={`${picked}/${participants.length}`} />
          <Stat label="Ice creams" value={totalQty(lines)} />
        </div>
      </div>

      <div>
        <div className="flex gap-2" role="tablist" aria-label="Dashboard view">
          {(
            [
              ["items", "🍦 By item"],
              ["people", "🙋 By person"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              id={`tab-${key}`}
              aria-controls={`panel-${key}`}
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "min-h-12 flex-1 rounded-full px-4 font-display font-medium sm:flex-none",
                tab === key ? "bg-vanilla text-ink" : "bg-night-3 text-vanilla/80 hover:bg-night-4",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "items" ? (
          <ul id="panel-items" role="tabpanel" aria-labelledby="tab-items" className="mt-4 flex flex-col gap-3">
            {items.map((it) => {
              const qty = qtyByItem.get(it.id) ?? 0;
              const name = it.menu_items?.name ?? "Ice cream";
              const price = it.price_override ?? it.base_price;
              return (
                <li key={it.id} className="flex items-center gap-3 rounded-[var(--radius-card)] bg-vanilla p-3 text-ink shadow-chunky">
                  <ItemImage path={it.menu_items?.image_path ?? null} name={name} className={cn("size-16 shrink-0 rounded-2xl", it.is_sold_out && "grayscale")} sizes="64px" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-semibold">
                      {name} <span className="tabular-nums text-strawberry-600">× {qty}</span>
                    </p>
                    <p className="text-sm text-ink-soft">
                      {formatMoney(price, currency)} each · {formatMoney(qty * price, currency)}
                    </p>
                  </div>
                  {editable ? (
                    <button
                      type="button"
                      aria-pressed={it.is_sold_out}
                      onClick={() => toggleSoldOut(it.id, !it.is_sold_out)}
                      className={cn(
                        "min-h-12 shrink-0 rounded-2xl border-2 px-3 text-sm font-extrabold",
                        it.is_sold_out ? "border-cherry bg-cherry text-white" : "border-ink/20 text-ink-soft hover:border-ink/50",
                      )}
                    >
                      {it.is_sold_out ? "🚫 Sold out" : "Mark sold out"}
                    </button>
                  ) : it.is_sold_out ? (
                    <span className="rounded-full bg-cherry px-2 py-1 text-xs font-extrabold text-white">Sold out</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <div id="panel-people" role="tabpanel" aria-labelledby="tab-people" className="mt-4 flex flex-col gap-3">
            {groups.length === 0 ? (
              <EmptyState emoji="👀" title="Nobody here yet">
                Share the PIN so people can join.
              </EmptyState>
            ) : (
              groups.map((g) => (
                <section key={g.participant.id} className="rounded-[var(--radius-card)] bg-vanilla p-4 text-ink shadow-chunky" aria-label={g.participant.display_name}>
                  <header className="flex items-center justify-between gap-2">
                    <h3 className="truncate font-display text-xl font-semibold">{g.participant.display_name}</h3>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-3 py-1 text-xs font-extrabold",
                        g.qty > 0 ? "bg-mint text-ink" : "bg-mango text-ink",
                      )}
                    >
                      {g.qty > 0 ? `✅ Picked ${g.qty}` : "🤔 Still choosing"}
                    </span>
                  </header>
                  {g.people.map(({ person, lines: pl }) =>
                    pl.length === 0 && !person.is_proxy ? null : (
                      <div key={person.id} className="mt-3">
                        {person.is_proxy ? (
                          <p className="text-sm font-extrabold text-blueberry-600">
                            For {person.name} <span className="font-bold text-ink-soft">(picked by {g.participant.display_name})</span>
                          </p>
                        ) : null}
                        {pl.length === 0 ? <p className="text-sm text-ink-soft">No picks yet</p> : null}
                        <ul className="mt-1 flex flex-col gap-2">
                          {pl.map((l) => (
                            <li key={l.id} className="flex items-center gap-2 rounded-2xl bg-white/70 p-2 pl-3">
                              <div className="min-w-0 flex-1">
                                <p className="font-bold">
                                  <span className="tabular-nums">{l.qty} ×</span> {l.item_name}
                                </p>
                                {l.note ? <p className="text-sm text-ink-soft">📝 {l.note}</p> : null}
                              </div>
                              {editable ? (
                                <div className="flex items-center gap-1">
                                  <SmallBtn label={`One less ${l.item_name} for ${l.for_name}`} onClick={() => setLineQty(l, l.qty - 1)}>
                                    −
                                  </SmallBtn>
                                  <SmallBtn label={`One more ${l.item_name} for ${l.for_name}`} onClick={() => setLineQty(l, l.qty + 1)} disabled={l.qty >= 20}>
                                    +
                                  </SmallBtn>
                                  <SmallBtn label={`Remove ${l.item_name} for ${l.for_name}`} onClick={() => setLineQty(l, 0)} danger>
                                    🗑
                                  </SmallBtn>
                                </div>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ),
                  )}
                </section>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-night-2 px-2 py-3 ring-1 ring-white/5">
      <p className="font-display text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
      <p className="text-xs font-bold uppercase tracking-wide text-vanilla/70">{label}</p>
    </div>
  );
}

function SmallBtn({ children, label, onClick, disabled, danger }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "grid size-11 place-items-center rounded-full text-lg font-bold transition-transform active:scale-90 disabled:opacity-40",
        danger ? "bg-cherry/15 text-cherry hover:bg-cherry/25" : "bg-ink text-vanilla",
      )}
    >
      {children}
    </button>
  );
}
