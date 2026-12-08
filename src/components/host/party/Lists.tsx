"use client";

import { useState, type FormEvent } from "react";
import { formatMoney } from "@/lib/money";
import { groupByPerson, tallyByItem, grandTotal, type Line } from "@/lib/tally";
import { parseMoneyInput } from "@/lib/schemas";
import { cn } from "@/lib/cn";
import { BudgetBar } from "@/components/ui/ProgressBar";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ItemImage } from "@/components/ui/ItemImage";

/* ------------------------------------------------------------------ */
/* Budget summary (dashboard + shopping list)                          */
/* ------------------------------------------------------------------ */
export function BudgetSummary({ total, budget, currency, sponsor }: { total: number; budget: number | null; currency: string; sponsor: string }) {
  const left = budget != null ? budget - total : null;
  const ratio = budget ? total / budget : 0;
  return (
    <div className="rounded-[var(--radius-card)] bg-night-2 p-5 ring-1 ring-white/5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-vanilla/70">Running total</p>
          <p className="font-display text-4xl font-bold tabular-nums sm:text-5xl">{formatMoney(total, currency)}</p>
        </div>
        <p className="text-right text-vanilla/80">
          Sponsor: <strong className="text-vanilla">{sponsor}</strong>
          {budget != null ? (
            <>
              <br />
              Budget: <strong className="text-vanilla">{formatMoney(budget, currency)}</strong>
            </>
          ) : null}
        </p>
      </div>
      {budget != null ? (
        <div className="mt-4">
          <BudgetBar
            value={total}
            max={budget}
            label="Spending against the sponsor's budget"
            valueText={`${formatMoney(total, currency)} of ${formatMoney(budget, currency)}`}
          />
          <p
            className={cn(
              "mt-2 font-bold",
              left! < 0 ? "text-cherry" : ratio >= 0.85 ? "text-mango" : "text-mint",
            )}
          >
            {left! < 0
              ? `⚠️ Over budget by ${formatMoney(-left!, currency)}`
              : ratio >= 0.85
                ? `🟡 Nearly there — ${formatMoney(left!, currency)} left`
                : `✅ ${formatMoney(left!, currency)} left`}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Big tickable row                                                    */
/* ------------------------------------------------------------------ */
function CheckRow({
  checked,
  onChange,
  readOnly,
  label,
  children,
}: {
  checked: boolean;
  onChange?: (v: boolean) => void;
  readOnly?: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li>
      <label
        className={cn(
          "flex items-center gap-4 rounded-[var(--radius-card)] p-3 pr-4 shadow-chunky transition-all",
          checked ? "bg-mint-300 text-ink" : "bg-vanilla text-ink",
          readOnly ? "cursor-default" : "cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-mango",
        )}
      >
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={readOnly}
          onChange={(e) => onChange?.(e.target.checked)}
          aria-label={label}
        />
        <span
          aria-hidden
          className={cn(
            "grid size-10 shrink-0 select-none place-items-center rounded-xl border-[3px] text-2xl font-bold transition-colors",
            checked ? "animate-pop border-mint-600 bg-mint-600 text-white" : "border-ink/30 bg-white",
          )}
        >
          {checked ? "✓" : null}
        </span>
        <div className={cn("min-w-0 flex-1", checked && "opacity-75")}>{children}</div>
      </label>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Shopping list                                                       */
/* ------------------------------------------------------------------ */
export function ShoppingList({
  lines,
  currency,
  sponsor,
  budget,
  readOnly,
  onToggleItem,
  onSetGiven,
}: {
  lines: Line[];
  currency: string;
  sponsor: string;
  budget: number | null;
  readOnly?: boolean;
  onToggleItem?: (partyItemId: string, purchased: boolean) => void;
  onSetGiven?: (amount: number) => void;
}) {
  const items = tallyByItem(lines);
  const total = grandTotal(lines);
  const done = items.filter((i) => i.purchased).length;

  if (items.length === 0) return <EmptyState emoji="🛒" title="Nothing to buy">Nobody picked anything this time.</EmptyState>;

  return (
    <div className="flex flex-col gap-4">
      <p className="font-bold text-vanilla/80" aria-live="polite">
        🛒 {done} of {items.length} in the basket
      </p>
      <ul className="flex flex-col gap-3">
        {items.map((i) => (
          <CheckRow
            key={i.partyItemId}
            checked={i.purchased}
            readOnly={readOnly}
            onChange={(v) => onToggleItem?.(i.partyItemId, v)}
            label={`${i.qty} × ${i.name} bought`}
          >
            <div className="flex items-center gap-3">
              <ItemImage path={i.imagePath} name={i.name} className="size-14 shrink-0 rounded-2xl" sizes="56px" />
              <div className="min-w-0 flex-1">
                <p className={cn("font-display text-xl font-semibold", i.purchased && "line-through decoration-2")}>
                  <span className="tabular-nums">{i.qty} ×</span> {i.name}
                </p>
                <p className="text-sm text-ink-soft">
                  {formatMoney(i.unitPrice, currency)} each
                  {i.notes.length ? <span className="block truncate">📝 {i.notes.join(" · ")}</span> : null}
                </p>
              </div>
              <p className="font-display text-lg font-semibold tabular-nums">{formatMoney(i.total, currency)}</p>
            </div>
          </CheckRow>
        ))}
      </ul>

      <div className="rounded-[var(--radius-card)] bg-night-2 p-5 ring-1 ring-white/5">
        <dl className="grid grid-cols-[1fr_auto] gap-y-2 text-lg">
          <dt className="font-display text-xl font-semibold">Grand total</dt>
          <dd className="text-right font-display text-2xl font-bold tabular-nums">{formatMoney(total, currency)}</dd>
          {budget != null ? (
            <>
              <dt className="text-vanilla/80">Money from {sponsor}</dt>
              <dd className="text-right tabular-nums">{formatMoney(budget, currency)}</dd>
              <dt className={cn("font-bold", budget - total < 0 ? "text-cherry" : "text-mint")}>
                {budget - total < 0 ? "⚠️ Short by" : "💰 Change expected"}
              </dt>
              <dd className={cn("text-right font-bold tabular-nums", budget - total < 0 ? "text-cherry" : "text-mint")}>
                {formatMoney(Math.abs(budget - total), currency)}
              </dd>
            </>
          ) : null}
        </dl>
        {!readOnly && onSetGiven ? <GivenForm currency={currency} sponsor={sponsor} current={budget} onSave={onSetGiven} /> : null}
      </div>
    </div>
  );
}

function GivenForm({ currency, sponsor, current, onSave }: { currency: string; sponsor: string; current: number | null; onSave: (n: number) => void }) {
  const [open, setOpen] = useState(current == null);
  const [value, setValue] = useState(current != null ? String(current) : "");
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseMoneyInput(value);
    if (n == null || Number.isNaN(n) || n < 0 || n > 9999999) {
      setError("Enter an amount, e.g. 5000");
      return;
    }
    setError(null);
    onSave(n);
    setOpen(false);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 min-h-11 text-sm font-bold text-mint underline">
        Got a different amount from {sponsor}?
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2">
      <label className="flex min-w-48 flex-1 flex-col gap-1">
        <span className="text-sm font-bold text-vanilla/80">
          Money given by {sponsor} ({currency})
        </span>
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="5000"
          aria-invalid={error ? true : undefined}
          className="min-h-12 rounded-2xl bg-vanilla px-4 text-lg text-ink outline-none focus:ring-3 focus:ring-strawberry-600"
        />
      </label>
      <Button type="submit" variant="mint">
        Save
      </Button>
      {error ? (
        <p role="alert" className="w-full text-sm font-bold text-strawberry-300">
          ⚠️ {error}
        </p>
      ) : null}
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Hand-out list                                                       */
/* ------------------------------------------------------------------ */
export function HandoutList({
  lines,
  currency,
  readOnly,
  onTogglePerson,
}: {
  lines: Line[];
  currency: string;
  readOnly?: boolean;
  onTogglePerson?: (personId: string, handedOut: boolean) => void;
}) {
  const people = groupByPerson(lines);
  const done = people.filter((p) => p.handedOut).length;

  if (people.length === 0) return <EmptyState emoji="🎁" title="Nobody to hand out to">No picks were made.</EmptyState>;

  return (
    <div className="flex flex-col gap-4">
      <p className="font-bold text-vanilla/80" aria-live="polite">
        🎁 {done} of {people.length} people served
      </p>
      <ul className="flex flex-col gap-3">
        {people.map((p) => (
          <CheckRow
            key={p.personId}
            checked={p.handedOut}
            readOnly={readOnly}
            onChange={(v) => onTogglePerson?.(p.personId, v)}
            label={`${p.name} got their ice cream`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className={cn("font-display text-xl font-semibold", p.handedOut && "line-through decoration-2")}>
                {p.name}
                {p.isProxy ? (
                  <span className="ml-2 inline-block rounded-full bg-blueberry/40 px-2 py-0.5 align-middle text-xs font-extrabold text-ink">
                    picked by {p.pickedBy}
                  </span>
                ) : null}
              </p>
              <p className="text-sm font-bold tabular-nums text-ink-soft">{formatMoney(p.total, currency)}</p>
            </div>
            <ul className="mt-1 text-ink">
              {p.lines.map((l) => (
                <li key={l.id} className="text-base">
                  <span className="font-bold tabular-nums">{l.qty} ×</span> {l.item_name}
                  {l.note ? <span className="block pl-6 text-sm text-ink-soft">📝 {l.note}</span> : null}
                </li>
              ))}
            </ul>
          </CheckRow>
        ))}
      </ul>
    </div>
  );
}
