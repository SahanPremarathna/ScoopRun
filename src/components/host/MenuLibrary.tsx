"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Tables } from "@/types/database";
import { useHost } from "@/hooks/useHost";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ItemImage } from "@/components/ui/ItemImage";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toaster";
import { MenuItemForm } from "./MenuItemForm";

type Item = Tables<"menu_items">;

export function MenuLibrary() {
  const host = useHost();
  const [items, setItems] = useState<Item[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Item | "new" | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabaseBrowser().from("menu_items").select("*").order("created_at", { ascending: false });
    if (error) toast("Couldn't load your menu", "error");
    else setItems(data);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
  }, [load]);

  async function setArchived(item: Item, archived: boolean) {
    setItems((cur) => cur?.map((i) => (i.id === item.id ? { ...i, is_archived: archived } : i)) ?? cur);
    const { error } = await supabaseBrowser().from("menu_items").update({ is_archived: archived }).eq("id", item.id);
    if (error) {
      toast("Couldn't update — try again", "error");
      void load();
    } else {
      toast(archived ? `${item.name} archived` : `${item.name} is back on the menu`, "success");
    }
  }

  if (!host || !items) return <ScreenSkeleton label="Loading menu…" />;

  const currency = host.profile?.default_currency ?? "LKR";
  const active = items.filter((i) => !i.is_archived);
  const archived = items.filter((i) => i.is_archived);
  const shown = showArchived ? archived : active;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-32 pt-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Menu library 🍨</h1>
          <p className="mt-1 text-vanilla/75">Saved for every party. Pick today&apos;s items when you start one.</p>
        </div>
        <Button size="lg" onClick={() => setEditing("new")} className="hidden sm:inline-flex">
          ＋ Add ice cream
        </Button>
      </div>

      <div className="mt-6 flex gap-2" role="tablist" aria-label="Menu filter">
        {[
          { key: false, label: `On the menu (${active.length})` },
          { key: true, label: `Archived (${archived.length})` },
        ].map((t) => (
          <button
            key={String(t.key)}
            role="tab"
            aria-selected={showArchived === t.key}
            onClick={() => setShowArchived(t.key)}
            className={cn(
              "min-h-12 rounded-full px-4 font-display font-medium",
              showArchived === t.key ? "bg-vanilla text-ink" : "bg-night-3 text-vanilla/80 hover:bg-night-4",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {shown.length === 0 ? (
          showArchived ? (
            <EmptyState emoji="🗃️" title="Nothing archived">
              Archived items hide from new parties but stay in your history.
            </EmptyState>
          ) : (
            <EmptyState emoji="🍨" title="No scoops yet">
              Add your canteen&apos;s ice creams with a photo and price. You only do this once!
              <div className="mt-4">
                <Button size="lg" onClick={() => setEditing("new")}>
                  ＋ Add your first ice cream
                </Button>
              </div>
            </EmptyState>
          )
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {shown.map((item, i) => (
              <li
                key={item.id}
                className="animate-float-in overflow-hidden rounded-[var(--radius-card)] bg-vanilla text-ink shadow-chunky"
                style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
              >
                <button type="button" onClick={() => setEditing(item)} className="block w-full text-left" aria-label={`Edit ${item.name}`}>
                  <ItemImage path={item.image_path} name={item.name} className={cn("aspect-square", item.is_archived && "grayscale")} />
                  <div className="p-3">
                    <h2 className="truncate font-display text-lg font-semibold">{item.name}</h2>
                    <p className="font-bold text-strawberry-600">{formatMoney(item.price, currency)}</p>
                    {item.tags.length ? (
                      <p className="mt-1 truncate text-xs font-bold capitalize text-ink-soft">{item.tags.join(" · ")}</p>
                    ) : null}
                  </div>
                </button>
                <div className="px-3 pb-3">
                  <button
                    type="button"
                    onClick={() => setArchived(item, !item.is_archived)}
                    className="min-h-11 w-full rounded-xl border-2 border-ink/15 text-sm font-bold text-ink-soft hover:border-ink/40 hover:text-ink"
                  >
                    {item.is_archived ? "↩︎ Restore" : "🗃️ Archive"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Mobile primary action */}
      <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-night via-night/90 to-transparent px-4 pb-safe pt-6 sm:hidden">
        <Button size="lg" className="w-full" onClick={() => setEditing("new")}>
          ＋ Add ice cream
        </Button>
      </div>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New ice cream" : "Edit ice cream"}
        variant="sheet"
      >
        {editing !== null ? (
          <MenuItemForm
            key={editing === "new" ? "new" : editing.id}
            hostId={host.id}
            currency={currency}
            item={editing === "new" ? null : editing}
            onSaved={() => {
              setEditing(null);
              void load();
            }}
          />
        ) : null}
      </Modal>
    </main>
  );
}
