"use client";

import { useRef } from "react";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { PartyMenuItem } from "@/lib/schemas";
import { ItemImage } from "@/components/ui/ItemImage";

type Props = {
  item: PartyMenuItem;
  currency: string;
  /** This is the person's one treat. */
  picked: boolean;
  /** The person already has a different treat → tapping this one swaps. */
  hasOtherPick: boolean;
  note: string | null;
  forName: string;
  disabled?: boolean;
  onPick: () => void;
  onRemove: () => void;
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

/** Big photo card. One treat per person: tap to pick, tap another to swap. Sold-out overlay is live. */
export function ItemCard({ item, currency, picked, hasOtherPick, note, forName, disabled, onPick, onRemove, onEditNote, priority }: Props) {
  const ref = useRef<HTMLLIElement>(null);
  const soldOut = item.is_sold_out;
  const canPick = !disabled && !picked && !soldOut;

  const pick = () => {
    if (!canPick) return;
    bounce(ref.current);
    onPick();
  };

  const price = formatMoney(item.price, currency);
  const label = soldOut
    ? `${item.name}, sold out`
    : picked
      ? `${item.name}, picked for ${forName}`
      : `${hasOtherPick ? "Switch to" : "Pick"} ${item.name} for ${forName}, ${price}`;

  return (
    <li
      ref={ref}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-vanilla text-ink shadow-chunky transition-[box-shadow,outline-color,opacity]",
        picked && "outline-solid outline-4 outline-strawberry",
        hasOtherPick && !picked && !soldOut && "opacity-80 hover:opacity-100",
      )}
    >
      <button
        type="button"
        onClick={pick}
        disabled={!canPick && !picked}
        aria-pressed={picked}
        aria-label={label}
        className={cn("relative block w-full text-left disabled:cursor-not-allowed", picked && "cursor-default")}
      >
        <ItemImage
          path={item.image_path}
          name={item.name}
          priority={priority}
          className={cn("aspect-square", soldOut && !picked && "grayscale")}
          sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 48vw"
        />
        {picked ? (
          <span
            aria-hidden
            className="absolute right-2 top-2 grid size-11 animate-pop place-items-center rounded-full bg-strawberry font-display text-2xl font-bold text-ink shadow-chunky ring-4 ring-vanilla"
          >
            ✓
          </span>
        ) : null}
        {soldOut && !picked ? (
          <span className="absolute inset-0 grid place-items-center bg-ink/45">
            <span className="-rotate-6 rounded-2xl bg-cherry px-3 py-1.5 font-display text-lg font-bold text-white shadow-chunky">Sold out 😢</span>
          </span>
        ) : null}
        <span className="block px-3 pb-1 pt-2.5">
          <span className="block font-display text-lg font-semibold leading-tight">{item.name}</span>
          <span className="mt-0.5 block font-extrabold text-strawberry-600">{price}</span>
          {item.tags.length ? <span className="mt-0.5 block truncate text-xs font-bold capitalize text-ink-soft">{item.tags.join(" · ")}</span> : null}
        </span>
      </button>

      <div className="mt-auto px-3 pb-3 pt-1">
        {picked ? (
          <div className="flex flex-col gap-2">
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
            <button
              type="button"
              onClick={onRemove}
              disabled={disabled}
              aria-label={`Remove ${item.name} for ${forName}`}
              className="min-h-10 rounded-xl text-sm font-bold text-cherry underline-offset-2 hover:underline"
            >
              Remove
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={pick}
            disabled={!canPick}
            tabIndex={-1}
            aria-hidden
            className={cn(
              "min-h-11 w-full rounded-xl font-display font-semibold transition-transform active:scale-95 disabled:opacity-40",
              hasOtherPick ? "border-2 border-ink/80 text-ink" : "bg-ink text-vanilla",
            )}
          >
            {soldOut ? "Sold out" : hasOtherPick ? "⇄ Switch" : "Pick this"}
          </button>
        )}
      </div>
    </li>
  );
}
