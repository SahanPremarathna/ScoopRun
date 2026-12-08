"use client";

import { formatMoney, sumMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { PartyState } from "@/lib/schemas";
import type { Pick } from "@/hooks/useParticipantParty";
import { QtyStepper } from "@/components/ui/QtyStepper";
import { EmptyState } from "@/components/ui/EmptyState";

export type PickGroup = {
  person: PartyState["people"][number];
  lines: { item: PartyState["items"][number]; pick: Pick }[];
  total: number;
  qty: number;
};

export function buildGroups(state: PartyState, picks: Record<string, Pick>): PickGroup[] {
  return state.people.map((person) => {
    const lines = state.items
      .map((item) => ({ item, pick: picks[`${person.id}:${item.party_item_id}`] }))
      .filter((l): l is { item: PartyState["items"][number]; pick: Pick } => Boolean(l.pick && l.pick.qty > 0));
    return {
      person,
      lines,
      total: sumMoney(lines.map((l) => l.pick.qty * l.item.price)),
      qty: lines.reduce((n, l) => n + l.pick.qty, 0),
    };
  });
}

/** Everything this participant picked, grouped by person. Editable unless `readOnly`. */
export function MyPicksList({
  state,
  groups,
  readOnly,
  handedOut,
  onQty,
  onEditNote,
  onRemovePerson,
}: {
  state: PartyState;
  groups: PickGroup[];
  readOnly?: boolean;
  handedOut?: Set<string>;
  onQty?: (personId: string, itemId: string, qty: number, note: string | null) => void;
  onEditNote?: (personId: string, itemId: string) => void;
  onRemovePerson?: (personId: string, name: string) => void;
}) {
  const currency = state.party.currency;
  const visible = groups.filter((g) => g.qty > 0 || (g.person.is_proxy && !readOnly));
  if (visible.length === 0) {
    return (
      <EmptyState emoji="🍨" title="No scoops yet">
        {readOnly ? "You didn't pick anything this time." : "Tap an ice cream to add it."}
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {visible.map((g) => (
        <section key={g.person.id} aria-label={`Picks for ${g.person.name}`} className="rounded-[var(--radius-card)] bg-white/70 p-4 ring-1 ring-ink/10">
          <header className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-xl font-semibold text-ink">
                {g.person.is_proxy ? g.person.name : `${g.person.name} (you)`}
              </h3>
              {g.person.is_proxy ? <p className="text-sm font-bold text-blueberry-600">picked by you</p> : null}
            </div>
            <div className="text-right">
              <p className="font-display font-semibold tabular-nums text-ink">{formatMoney(g.total, currency)}</p>
              {handedOut?.has(g.person.id) ? (
                <p className="text-sm font-extrabold text-mint-600">✅ Handed out</p>
              ) : null}
            </div>
          </header>
          {g.lines.length === 0 ? <p className="mt-2 text-ink-soft">Nothing yet for {g.person.name}.</p> : null}
          <ul className="mt-2 flex flex-col gap-2">
            {g.lines.map(({ item, pick }) => (
              <li key={item.party_item_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-vanilla p-2 pl-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink">
                    {readOnly ? <span className="tabular-nums">{pick.qty} × </span> : null}
                    {item.name}
                  </p>
                  <p className="text-sm text-ink-soft">
                    {formatMoney(item.price, currency)} each
                    {item.is_sold_out ? <span className="ml-1 font-bold text-cherry">· sold out</span> : null}
                  </p>
                  {readOnly ? (
                    pick.note ? <p className="text-sm text-ink-soft">📝 {pick.note}</p> : null
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEditNote?.(g.person.id, item.party_item_id)}
                      className={cn("mt-0.5 min-h-9 text-left text-sm font-bold underline-offset-2 hover:underline", pick.note ? "text-ink" : "text-ink-soft")}
                    >
                      📝 {pick.note ?? "Add note"}
                    </button>
                  )}
                </div>
                {!readOnly ? (
                  <QtyStepper
                    size="sm"
                    value={pick.qty}
                    label={`${item.name} for ${g.person.name}`}
                    disableIncrement={item.is_sold_out}
                    onChange={(q) => onQty?.(g.person.id, item.party_item_id, q, pick.note)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
          {!readOnly && g.person.is_proxy ? (
            <button
              type="button"
              onClick={() => onRemovePerson?.(g.person.id, g.person.name)}
              className="mt-2 min-h-11 text-sm font-bold text-cherry underline-offset-2 hover:underline"
            >
              Remove {g.person.name}
            </button>
          ) : null}
        </section>
      ))}
    </div>
  );
}
