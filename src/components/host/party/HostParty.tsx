"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { grandTotal } from "@/lib/tally";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { PartyStatus } from "@/types/database";
import { useHostParty, type HostPartyData } from "@/hooks/useHostParty";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { celebrate } from "@/components/fx/confetti";
import { StatusBadge } from "../StatusBadge";
import { Bubbles } from "./Bubbles";
import { ConnectionPill } from "./ConnectionPill";
import { JoinPanel, formatPin } from "./JoinPanel";
import { LiveDashboard } from "./LiveDashboard";
import { HandoutList, ShoppingList } from "./Lists";

type Dialog = null | "lock" | "finish" | "cancel" | "pin";

export function HostParty() {
  const { id } = useParams<{ id: string }>();
  const { data, notFound, connection, mutate } = useHostParty(id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const prevStatus = useRef<PartyStatus | null>(null);

  // Confetti the moment the party flips to "locked".
  useEffect(() => {
    const s = data?.party.status ?? null;
    if (prevStatus.current && prevStatus.current !== "locked" && s === "locked") celebrate();
    prevStatus.current = s;
  }, [data?.party.status]);

  if (notFound) {
    return (
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-10">
        <EmptyState emoji="🫥" title="Party not found">
          It may have been deleted, or it belongs to another host.
          <div className="mt-4">
            <ButtonLink href="/host">Back to my parties</ButtonLink>
          </div>
        </EmptyState>
      </main>
    );
  }
  if (!data) return <ScreenSkeleton label="Loading party…" />;

  const { party } = data;

  async function setStatus(status: PartyStatus) {
    setBusy(true);
    const ok = await mutate(
      (d: HostPartyData) => ({ ...d, party: { ...d.party, status } }),
      () => supabaseBrowser().from("parties").update({ status }).eq("id", party.id),
    );
    setBusy(false);
    setDialog(null);
    return ok;
  }

  /** "All handed out": tick everyone off first (closed parties are read-only), then finish. */
  async function finishAllHandedOut() {
    setBusy(true);
    const ok = await mutate(
      (d: HostPartyData) => ({ ...d, lines: d.lines.map((l) => ({ ...l, is_handed_out: true })) }),
      () => supabaseBrowser().from("orders").update({ is_handed_out: true }).eq("party_id", party.id).eq("is_handed_out", false),
    );
    if (!ok) {
      setBusy(false);
      return;
    }
    await setStatus("closed");
  }

  const title = party.title || "Scoop Party";

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-36 pt-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={party.status} />
            {party.status !== "closed" ? <ConnectionPill state={connection} /> : null}
          </div>
          <h1 className="mt-1 truncate text-3xl font-bold sm:text-4xl">{title}</h1>
          <p className="text-vanilla/75">Treat by {party.sponsor_name} 💝</p>
        </div>
        {party.status === "picking" || party.status === "locked" ? (
          <button
            type="button"
            onClick={() => setDialog("pin")}
            className="min-h-12 rounded-2xl bg-night-3 px-4 font-display text-lg font-semibold tabular-nums hover:bg-night-4"
            aria-label={`Show join PIN ${party.pin}`}
          >
            PIN {formatPin(party.pin)} 📱
          </button>
        ) : null}
      </header>

      {party.status === "lobby" ? <Lobby data={data} /> : null}
      {party.status === "picking" ? <LiveDashboard data={data} mutate={mutate} editable /> : null}
      {party.status === "locked" ? <AfterLock data={data} mutate={mutate} /> : null}
      {party.status === "closed" ? <History data={data} /> : null}

      {/* -------- one primary action per screen, pinned to the bottom -------- */}
      {party.status !== "closed" ? (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-night via-night/95 to-transparent px-4 pb-safe pt-8">
          <div className="mx-auto flex max-w-6xl items-stretch gap-2 sm:items-center sm:justify-end [&>button:last-child]:flex-1 sm:[&>button:last-child]:flex-none">
            {party.status === "lobby" ? (
              <>
                <Button variant="ghost" onClick={() => setDialog("cancel")} className="px-3">
                  Cancel
                </Button>
                <Button size="xl" variant="mint" loading={busy} onClick={() => void setStatus("picking")}>
                  Open picking 🍦 ({data.participants.length} in)
                </Button>
              </>
            ) : null}
            {party.status === "picking" ? (
              <Button size="xl" onClick={() => setDialog("lock")}>
                Lock picks 🔒
              </Button>
            ) : null}
            {party.status === "locked" ? (
              <>
                <Button variant="outline" loading={busy} onClick={() => void setStatus("picking")} aria-label="Unlock picks">
                  🔓<span className="hidden sm:inline">Unlock picks</span>
                </Button>
                <Button size="xl" variant="mint" onClick={() => setDialog("finish")}>
                  All handed out ✅
                </Button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={dialog === "lock"}
        onClose={() => setDialog(null)}
        onConfirm={() => void setStatus("locked")}
        loading={busy}
        title="Lock everyone's picks? 🔒"
        confirmLabel="Yes, lock picks"
      >
        Nobody can change their picks after this, and you&apos;ll get the shopping list. Total so far:{" "}
        <strong className="text-ink">{formatMoney(grandTotal(data.lines), party.currency)}</strong>. You can unlock later if needed.
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "finish"}
        onClose={() => setDialog(null)}
        onConfirm={() => void finishAllHandedOut()}
        loading={busy}
        tone="mint"
        title="Everyone got their ice cream? ✅"
        confirmLabel="Yes, finish party"
      >
        Everyone is marked as handed out, the party moves to your history (read-only) and the PIN stops working.
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "cancel"}
        onClose={() => setDialog(null)}
        onConfirm={() => void setStatus("closed")}
        loading={busy}
        tone="danger"
        title="Cancel this party?"
        confirmLabel="Cancel party"
        cancelLabel="Keep it"
      >
        Everyone in the lobby will see that it&apos;s over.
      </ConfirmDialog>
      <Modal open={dialog === "pin"} onClose={() => setDialog(null)} title="Invite more people" className="!bg-night-2 [&_h2]:!text-vanilla">
        <div className="pb-4">
          <JoinPanel pin={party.pin} size="compact" />
        </div>
      </Modal>
    </main>
  );
}

/* ------------------------------------------------------------------ */

function Lobby({ data }: { data: HostPartyData }) {
  const names = data.participants.map((p) => ({ key: p.id, name: p.display_name }));
  return (
    <div className="flex flex-col gap-10">
      <section className="rounded-[32px] bg-night-2 p-6 ring-1 ring-white/5 sm:p-10" aria-label="How to join">
        <JoinPanel pin={data.party.pin} />
      </section>
      <section aria-labelledby="lobby-people" className="text-center">
        <h2 id="lobby-people" className="text-2xl font-semibold" aria-live="polite">
          {names.length === 0 ? "Waiting for people to join…" : `${names.length} ${names.length === 1 ? "person" : "people"} in the lobby`}
        </h2>
        <div className="mt-5">
          {names.length === 0 ? (
            <div aria-hidden className="animate-bob text-6xl">
              ⏳
            </div>
          ) : (
            <Bubbles names={names} />
          )}
        </div>
      </section>
    </div>
  );
}

type Mutate = ReturnType<typeof useHostParty>["mutate"];

function AfterLock({ data, mutate }: { data: HostPartyData; mutate: Mutate }) {
  const [tab, setTab] = useState<"shop" | "handout">("shop");
  const supabase = supabaseBrowser();
  const { party } = data;

  const toggleItem = (partyItemId: string, purchased: boolean) =>
    void mutate(
      (d) => ({ ...d, lines: d.lines.map((l) => (l.party_item_id === partyItemId ? { ...l, is_purchased: purchased } : l)) }),
      () => supabase.from("orders").update({ is_purchased: purchased }).eq("party_id", party.id).eq("party_item_id", partyItemId),
    );
  const togglePerson = (personId: string, handedOut: boolean) =>
    void mutate(
      (d) => ({ ...d, lines: d.lines.map((l) => (l.person_id === personId ? { ...l, is_handed_out: handedOut } : l)) }),
      () => supabase.from("orders").update({ is_handed_out: handedOut }).eq("party_id", party.id).eq("person_id", personId),
    );
  const setGiven = (amount: number) =>
    void mutate(
      (d) => ({ ...d, party: { ...d.party, sponsor_budget: amount } }),
      () => supabase.from("parties").update({ sponsor_budget: amount }).eq("id", party.id),
    );

  return (
    <ListTabs tab={tab} setTab={setTab}>
      {tab === "shop" ? (
        <ShoppingList
          lines={data.lines}
          currency={party.currency}
          sponsor={party.sponsor_name}
          budget={party.sponsor_budget}
          onToggleItem={toggleItem}
          onSetGiven={setGiven}
        />
      ) : (
        <HandoutList lines={data.lines} currency={party.currency} onTogglePerson={togglePerson} />
      )}
    </ListTabs>
  );
}

function History({ data }: { data: HostPartyData }) {
  const [tab, setTab] = useState<"shop" | "handout">("handout");
  const { party } = data;
  const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short" }).format(new Date(party.closed_at ?? party.created_at));
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-card)] bg-night-2 p-5 ring-1 ring-white/5">
        <p className="text-vanilla/80">
          📜 Finished {when}. This is a read-only record.
          <br />
          <strong className="text-vanilla">
            {formatMoney(grandTotal(data.lines), party.currency)} · {data.lines.reduce((n, l) => n + l.qty, 0)} ice creams ·{" "}
            {data.participants.length} people
          </strong>
        </p>
        <ButtonLink href={`/host/new?from=${party.id}`} size="lg">
          🔁 Same as last time
        </ButtonLink>
      </div>
      <ListTabs tab={tab} setTab={setTab}>
        {tab === "shop" ? (
          <ShoppingList lines={data.lines} currency={party.currency} sponsor={party.sponsor_name} budget={party.sponsor_budget} readOnly />
        ) : (
          <HandoutList lines={data.lines} currency={party.currency} readOnly />
        )}
      </ListTabs>
    </div>
  );
}

function ListTabs({ tab, setTab, children }: { tab: "shop" | "handout"; setTab: (t: "shop" | "handout") => void; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="sticky top-16 z-10 -mx-4 bg-night/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-full sm:px-0">
        <div className="flex gap-2 rounded-full bg-night-3 p-1.5" role="tablist" aria-label="Lists">
          {(
            [
              ["shop", "🛒 Shopping list"],
              ["handout", "🎁 Hand-out list"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              aria-controls="list-panel"
              onClick={() => setTab(key)}
              className={cn(
                "min-h-12 flex-1 rounded-full font-display text-lg font-medium transition-colors",
                tab === key ? "bg-vanilla text-ink shadow-chunky" : "text-vanilla/80 hover:bg-white/5",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div id="list-panel" role="tabpanel" className="mt-2">
        {children}
      </div>
    </div>
  );
}
