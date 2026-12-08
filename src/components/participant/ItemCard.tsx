"use client";

import { useRef } from "react";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { PartyMenuItem } from "@/lib/schemas";
import { ItemImage } from "@/components/ui/ItemImage";
import { QtyStepper } from "@/components/ui/QtyStepper";

type Props = {
  item: PartyMenuItem;
  currency: string;
  qty: number;
  note: string | null;
  forName: string;
  disabled?: boolean;
  onQty: (qty: number) => void;
  onEditNote: () => void;
  priority?: boolean;
};

function bounce(el: HTMLElement | null) {
  if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.animate(
    [{ transform: "scale(1)" }, { transform: "scale(0.95)" }, { transform: "scale(1.035)" }, { transform: "scale(1)" }],
    { duration: 360, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
  );
}

/** Big photo card. Tap to add; +/− once added; sold-out overlay is live. */
export function ItemCard({ item, currency, qty, note, forName, disabled, onQty, onEditNote, priority }: Props) {
  const ref = useRef<HTMLLIElement>(null);
  const soldOut = item.is_sold_out;
  const canAdd = !disabled && !soldOut && qty < 20;

  const change = (next: number) => {
    if (next > qty) bounce(ref.current);
    onQty(next);
  };

  return (
    <li
      ref={ref}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-vanilla text-ink shadow-chunky transition-[box-shadow,outline-color]",
        qty > 0 && "outline-solid outline-4 outline-strawberry",
      )}
    >
      <button
        type="button"
        onClick={() => canAdd && change(qty + 1)}
        disabled={!canAdd}
        aria-label={soldOut ? `${item.name}, sold out` : `Add ${item.name} for ${forName}, ${formatMoney(item.price, currency)}${qty ? `, ${qty} picked` : ""}`}
        className="relative block w-full text-left disabled:cursor-not-allowed"
      >
        <ItemImage
          path={item.image_path}
          name={item.name}
          priority={priority}
          className={cn("aspect-square", soldOut && "grayscale")}
          sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 48vw"
        />
        {qty > 0 ? (
          <span
            key={qty}
            aria-hidden
            className="absolute right-2 top-2 grid size-11 animate-pop place-items-center rounded-full bg-strawberry font-display text-xl font-bold text-ink shadow-chunky ring-4 ring-vanilla"
          >
            {qty}
          </span>
        ) : null}
        {soldOut ? (
          <span className="absolute inset-0 grid place-items-center bg-ink/45">
            <span className="-rotate-6 rounded-2xl bg-cherry px-3 py-1.5 font-display text-lg font-bold text-white shadow-chunky">Sold out 😢</span>
          </span>
        ) : null}
        <span className="block px-3 pb-1 pt-2.5">
          <span className="block font-display text-lg font-semibold leading-tight">{item.name}</span>
          <span className="mt-0.5 block font-extrabold text-strawberry-600">{formatMoney(item.price, currency)}</span>
          {item.tags.length ? <span className="mt-0.5 block truncate text-xs font-bold capitalize text-ink-soft">{item.tags.join(" · ")}</span> : null}
        </span>
      </button>

      <div className="mt-auto px-3 pb-3 pt-1">
        {qty > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="flex justify-center">
              <QtyStepper value={qty} onChange={change} label={item.name} disableIncrement={!canAdd} size="sm" />
            </div>
            <button
              type="button"
              onClick={onEditNote}
              disabled={disabled}
              className={cn(
                "min-h-11 truncate rounded-xl px-2 text-sm font-bold transition-colors",
                note ? "bg-mint-300 text-ink" : "border-2 border-dashed border-ink/20 text-ink-soft hover:border-ink/40",
              )}
            >
              📝 {note ? note : "Add note"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => canAdd && change(1)}
            disabled={!canAdd}
            tabIndex={-1}
            aria-hidden
            className="min-h-11 w-full rounded-xl bg-ink font-display font-semibold text-vanilla transition-transform active:scale-95 disabled:opacity-40"
          >
            {soldOut ? "Sold out" : "＋ Add"}
          </button>
        )}
      </div>
    </li>
  );
}
