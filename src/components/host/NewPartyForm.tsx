"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { formatMoney } from "@/lib/money";
import { parseMoneyInput, partyFormSchema } from "@/lib/schemas";
import { toAppError } from "@/lib/rpc";
import { cn } from "@/lib/cn";
import type { Tables } from "@/types/database";
import { useHost } from "@/hooks/useHost";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { ItemImage } from "@/components/ui/ItemImage";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toaster";

type MenuItem = Tables<"menu_items">;

export function NewPartyForm() {
  const router = useRouter();
  const fromId = useSearchParams().get("from");
  const host = useHost();

  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [title, setTitle] = useState("");
  const [sponsorName, setSponsorName] = useState("");
  const [budget, setBudget] = useState("");
  const [currency, setCurrency] = useState("LKR");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [showMore, setShowMore] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [clonedFrom, setClonedFrom] = useState<string | null>(null);

  // Load library + smart defaults (last sponsor, or a party to clone).
  useEffect(() => {
    if (!host) return;
    let alive = true;
    void (async () => {
      const supabase = supabaseBrowser();
      const [{ data: items }, { data: source }] = await Promise.all([
        supabase.from("menu_items").select("*").eq("is_archived", false).order("name"),
        fromId
          ? supabase.from("parties").select("*").eq("id", fromId).maybeSingle()
          : supabase.from("parties").select("*").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (!alive) return;
      const lib = items ?? [];
      setMenu(lib);
      setCurrency(source?.currency ?? host.profile?.default_currency ?? "LKR");
      setSponsorName(source?.sponsor_name ?? host.profile?.display_name ?? "");

      if (fromId && source) {
        setClonedFrom(source.title || "your last party");
        setTitle(source.title ?? "");
        setBudget(source.sponsor_budget != null ? String(source.sponsor_budget) : "");
        const { data: pis } = await supabase.from("party_items").select("menu_item_id, price_override").eq("party_id", source.id);
        if (!alive) return;
        const libIds = new Set(lib.map((i) => i.id));
        const picked = (pis ?? []).filter((p) => libIds.has(p.menu_item_id));
        setSelected(new Set(picked.map((p) => p.menu_item_id)));
        setOverrides(
          Object.fromEntries(picked.filter((p) => p.price_override != null).map((p) => [p.menu_item_id, String(p.price_override)])),
        );
      } else {
        setSelected(new Set(lib.map((i) => i.id))); // default: whole library available
      }
    })();
    return () => {
      alive = false;
    };
  }, [host, fromId]);

  const allSelected = menu !== null && menu.length > 0 && selected.size === menu.length;
  const selectedCount = selected.size;

  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const ordered = useMemo(() => menu ?? [], [menu]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!menu) return;
    const budgetNum = parseMoneyInput(budget);
    const parsed = partyFormSchema.safeParse({
      title,
      sponsorName,
      sponsorBudget: budgetNum,
      currency,
      items: ordered
        .filter((i) => selected.has(i.id))
        .map((i) => ({ menu_item_id: i.id, price_override: parseMoneyInput(overrides[i.id] ?? "") })),
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] === "items" && issue.path.length > 1 ? `price:${ordered.filter((i) => selected.has(i.id))[Number(issue.path[1])]?.id}` : String(issue.path[0]);
        errs[key] ??= issue.message;
      }
      setErrors(errs);
      if (Object.keys(errs).some((k) => k.startsWith("price:"))) setShowMore(true);
      return;
    }
    setErrors({});
    setSaving(true);
    const { data, error } = await supabaseBrowser().rpc("create_party", {
      p_title: parsed.data.title || null,
      p_sponsor_name: parsed.data.sponsorName,
      p_sponsor_budget: parsed.data.sponsorBudget,
      p_currency: parsed.data.currency,
      p_items: parsed.data.items,
    });
    if (error || !data) {
      setSaving(false);
      toast(toAppError(error).message, "error");
      return;
    }
    router.push(`/host/party/${data.id}`);
  }

  if (!host || !menu) return <ScreenSkeleton label="Getting the freezer ready…" />;

  if (menu.length === 0) {
    return (
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-10">
        <EmptyState emoji="🧊" title="Your freezer is empty">
          Add a few ice creams (photo, name, price) to your menu library first.
          <div className="mt-4">
            <ButtonLink href="/host/menu" size="lg">
              Set up the menu
            </ButtonLink>
          </div>
        </EmptyState>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-36 pt-6 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">Start a Scoop Party 🎉</h1>
      {clonedFrom ? (
        <p className="mt-1 text-mint">🔁 Same as &ldquo;{clonedFrom}&rdquo; — tweak anything you like.</p>
      ) : (
        <p className="mt-1 text-vanilla/75">Everything is pre-filled. Check the sponsor and hit start.</p>
      )}

      <form id="new-party" onSubmit={submit} className="mt-6 flex flex-col gap-8" noValidate>
        <section className="grid gap-5 rounded-[var(--radius-card)] bg-night-2 p-5 ring-1 ring-white/5 sm:grid-cols-2">
          <Field
            label="Who's paying? 💸"
            value={sponsorName}
            onChange={(e) => setSponsorName(e.target.value)}
            placeholder="e.g. The boss (or you!)"
            maxLength={60}
            error={errors.sponsorName}
            autoComplete="off"
            hint={
              host.profile?.display_name && sponsorName !== host.profile.display_name ? (
                <button type="button" className="min-h-8 font-bold text-mint underline" onClick={() => setSponsorName(host.profile!.display_name!)}>
                  I&apos;m paying
                </button>
              ) : undefined
            }
          />
          <Field
            label={`Budget / money given (${currency}, optional)`}
            inputMode="decimal"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="5000"
            error={errors.sponsorBudget}
            autoComplete="off"
          />
          <Field
            label="Party name (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Friday treat 🍦"
            maxLength={60}
            error={errors.title}
            autoComplete="off"
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="currency" className="font-display text-base font-medium">
              Currency
            </label>
            <input
              id="currency"
              className={cn(inputClass, "uppercase")}
              value={currency}
              maxLength={3}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              aria-invalid={errors.currency ? true : undefined}
              aria-describedby={errors.currency ? "currency-err" : undefined}
            />
            {errors.currency ? (
              <p id="currency-err" role="alert" className="text-sm font-bold text-strawberry-300">
                ⚠️ {errors.currency}
              </p>
            ) : null}
          </div>
        </section>

        <section aria-labelledby="menu-h">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="menu-h" className="text-2xl font-semibold">
                Today&apos;s menu
              </h2>
              <p className="text-vanilla/75">
                {selectedCount} of {menu.length} selected · tap to toggle
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}>
                {showMore ? "Hide prices" : "Adjust prices"}
              </Button>
              <Button variant="outline" onClick={() => setSelected(allSelected ? new Set() : new Set(menu.map((i) => i.id)))}>
                {allSelected ? "Select none" : "Select all"}
              </Button>
            </div>
          </div>
          {errors.items ? (
            <p role="alert" className="mt-2 font-bold text-strawberry-300">
              ⚠️ {errors.items}
            </p>
          ) : null}

          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {ordered.map((item) => {
              const on = selected.has(item.id);
              const priceErr = errors[`price:${item.id}`];
              return (
                <li key={item.id} className={cn("overflow-hidden rounded-[var(--radius-card)] bg-vanilla text-ink shadow-chunky transition-opacity", !on && "opacity-55")}>
                  <button type="button" aria-pressed={on} onClick={() => toggle(item.id)} className="relative block w-full text-left">
                    <ItemImage path={item.image_path} name={item.name} className={cn("aspect-[4/3]", !on && "grayscale")} />
                    <span
                      aria-hidden
                      className={cn(
                        "absolute right-2 top-2 grid size-9 place-items-center rounded-full border-2 text-lg font-bold",
                        on ? "animate-pop border-ink bg-mint text-ink" : "border-ink/30 bg-vanilla/80 text-transparent",
                      )}
                    >
                      ✓
                    </span>
                    <span className="block p-3">
                      <span className="block truncate font-display font-semibold">{item.name}</span>
                      <span className="block text-sm font-bold text-ink-soft">
                        {overrides[item.id] && !Number.isNaN(parseMoneyInput(overrides[item.id]!)) ? (
                          <>
                            <s className="opacity-60">{formatMoney(item.price, currency)}</s>{" "}
                            <span className="text-strawberry-600">{formatMoney(parseMoneyInput(overrides[item.id]!) ?? item.price, currency)}</span>
                          </>
                        ) : (
                          formatMoney(item.price, currency)
                        )}
                      </span>
                    </span>
                  </button>
                  {showMore && on ? (
                    <div className="px-3 pb-3">
                      <label className="text-xs font-bold text-ink-soft" htmlFor={`ov-${item.id}`}>
                        Today&apos;s price
                      </label>
                      <input
                        id={`ov-${item.id}`}
                        inputMode="decimal"
                        placeholder={String(item.price)}
                        value={overrides[item.id] ?? ""}
                        onChange={(e) => setOverrides((o) => ({ ...o, [item.id]: e.target.value }))}
                        aria-invalid={priceErr ? true : undefined}
                        className="mt-1 min-h-11 w-full rounded-xl border-2 border-ink/15 bg-white px-3 text-ink outline-none focus:border-strawberry-600 aria-invalid:border-cherry"
                      />
                      {priceErr ? <p className="mt-1 text-xs font-bold text-cherry">{priceErr}</p> : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      </form>

      <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-night via-night/95 to-transparent px-4 pb-safe pt-8">
        <div className="mx-auto max-w-4xl">
          <Button type="submit" form="new-party" size="xl" className="w-full" loading={saving} disabled={selectedCount === 0}>
            Start the party · {selectedCount} treats 🍦
          </Button>
        </div>
      </div>
    </main>
  );
}
