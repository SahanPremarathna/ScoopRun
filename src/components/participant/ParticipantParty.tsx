"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { formatMoney, sumMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { PartyState } from "@/lib/schemas";
import { useParticipantParty, type Pick } from "@/hooks/useParticipantParty";
import type { ConnectionState } from "@/hooks/usePartyChannel";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { celebrate } from "@/components/fx/confetti";
import { Bubbles } from "@/components/host/party/Bubbles";
import { ItemCard } from "./ItemCard";
import { AddPersonDialog, NoteDialog } from "./Dialogs";
import { MyPicksList, buildGroups } from "./MyPicks";

export function ParticipantParty() {
  const { partyId } = useParams<{ partyId: string }>();
  const p = useParticipantParty(partyId);

  if (p.phase.kind === "no-session" || p.phase.kind === "expired") {
    return (
      <CenteredMessage emoji={p.phase.kind === "expired" ? "⌛" : "🙈"} title={p.phase.kind === "expired" ? "Your session ended" : "You're not in this party yet"}>
        Join with the PIN your host shared.
        <div className="mt-4">
          <ButtonLink href="/" size="lg">
            Enter PIN
          </ButtonLink>
        </div>
      </CenteredMessage>
    );
  }
  if (p.phase.kind === "error") {
    return (
      <CenteredMessage emoji="🧊" title="Brr, something froze">
        {p.phase.error.message}
        <div className="mt-4">
          <Button size="lg" onClick={() => void p.refresh()}>
            Try again
          </Button>
        </div>
      </CenteredMessage>
    );
  }
  if (!p.state || !p.session) return <ScreenSkeleton label="Loading the menu…" />;

  const status = p.state.party.status;
  if (status === "lobby") return <Waiting state={p.state} connection={p.connection} />;
  if (status === "locked" || status === "closed") return <Locked state={p.state} picks={p.picks} />;
  return <Picker hook={p} state={p.state} />;
}

/* ------------------------------------------------------------------ */

function CenteredMessage({ emoji, title, children }: { emoji: string; title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center p-6">
      <EmptyState emoji={emoji} title={title}>
        {children}
      </EmptyState>
    </main>
  );
}

function PartyHeader({ state, connection }: { state: PartyState; connection?: ConnectionState }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate font-display text-lg font-semibold">{state.party.title || "Scoop Party"} 🍦</p>
        <p className="truncate text-sm text-vanilla/70">Treat by {state.party.sponsor_name}</p>
      </div>
      {connection && connection !== "live" ? (
        <span role="status" className="shrink-0 rounded-full bg-mango/20 px-3 py-1 text-xs font-bold text-mango">
          {connection === "reconnecting" ? "Reconnecting…" : "Connecting…"}
        </span>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lobby: waiting for the host                                         */
/* ------------------------------------------------------------------ */
function Waiting({ state, connection }: { state: PartyState; connection: ConnectionState }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 pb-10 pt-6">
      <PartyHeader state={state} connection={connection} />
      <section className="flex flex-col items-center gap-3 text-center">
        <div aria-hidden className="animate-bob text-7xl">
          🎉
        </div>
        <h1 className="text-3xl font-bold">You&apos;re in, {state.me.display_name}!</h1>
        <p className="max-w-sm text-lg text-vanilla/80" aria-live="polite">
          Waiting for the host to open the menu… get your sweet tooth ready.
        </p>
      </section>
      <section aria-labelledby="who-h" className="text-center">
        <h2 id="who-h" className="mb-4 text-xl font-semibold text-vanilla/80">
          {state.roster.length} in the lobby
        </h2>
        <Bubbles size="md" names={state.roster.map((n, i) => ({ key: `${i}-${n}`, name: n === state.me.display_name ? `${n} (you)` : n }))} />
      </section>
      {state.items.length ? (
        <section aria-labelledby="peek-h">
          <h2 id="peek-h" className="mb-3 text-center text-xl font-semibold text-vanilla/80">
            Sneak peek at today&apos;s menu 👀
          </h2>
          <ul className="flex flex-wrap justify-center gap-2">
            {state.items.map((i) => (
              <li key={i.party_item_id} className="rounded-full bg-night-3 px-3 py-1.5 font-bold">
                {i.name} · {formatMoney(i.price, state.party.currency)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Picking                                                             */
/* ------------------------------------------------------------------ */
type Hook = ReturnType<typeof useParticipantParty>;

function Picker({ hook, state }: { hook: Hook; state: PartyState }) {
  const self = state.people.find((p) => !p.is_proxy) ?? state.people[0]!;
  const proxies = state.people.filter((p) => p.is_proxy);
  const [activeId, setActiveId] = useState(self.id);
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [noteFor, setNoteFor] = useState<{ personId: string; itemId: string } | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);

  // If the active proxy disappears (removed), fall back to "me".
  const active = state.people.find((p) => p.id === activeId) ?? self;
  const mode = active.is_proxy ? "other" : "me";

  const groups = useMemo(() => buildGroups(state, hook.picks), [state, hook.picks]);
  const myTotal = sumMoney(groups.map((g) => g.total));
  const myQty = groups.reduce((n, g) => n + g.qty, 0);

  const pickFor = (personId: string, itemId: string): Pick => hook.picks[`${personId}:${itemId}`] ?? { qty: 0, note: null };

  function chooseMode(next: "me" | "other") {
    if (next === "me") setActiveId(self.id);
    else if (proxies.length && proxies[proxies.length - 1]) setActiveId(active.is_proxy ? active.id : proxies[proxies.length - 1]!.id);
    else setAdding(true);
  }

  const noteItem = noteFor ? state.items.find((i) => i.party_item_id === noteFor.itemId) : null;
  const notePerson = noteFor ? state.people.find((p) => p.id === noteFor.personId) : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col pb-32">
      {/* ---------- sticky "who am I picking for" header ---------- */}
      <div className="sticky top-0 z-20 border-b border-white/5 bg-night/90 px-4 pb-3 pt-3 backdrop-blur-md">
        <PartyHeader state={state} connection={hook.connection} />
        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-full bg-night-3 p-1.5" role="radiogroup" aria-label="Who are you picking for?">
          {(
            [
              ["me", "For me"],
              ["other", "For someone else ➕"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => chooseMode(m)}
              className={cn(
                "min-h-12 rounded-full px-2 font-display text-base font-semibold transition-colors sm:text-lg",
                mode === m ? (m === "me" ? "bg-mint text-ink shadow-chunky" : "bg-blueberry text-ink shadow-chunky") : "text-vanilla/85 hover:bg-white/5",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "other" ? (
          <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="People you're picking for">
            {proxies.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active.id === p.id}
                onClick={() => setActiveId(p.id)}
                className={cn(
                  "min-h-11 shrink-0 rounded-full border-2 px-4 font-bold transition-colors",
                  active.id === p.id ? "border-blueberry bg-blueberry text-ink" : "border-blueberry/50 text-vanilla hover:bg-white/5",
                )}
              >
                {active.id === p.id ? "✓ " : ""}
                {p.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="min-h-11 shrink-0 rounded-full border-2 border-dashed border-vanilla/40 px-4 font-bold text-vanilla/85 hover:border-vanilla"
            >
              ＋ Add person
            </button>
          </div>
        ) : null}

        <p
          aria-live="polite"
          className={cn(
            "mt-3 rounded-2xl px-4 py-2 text-center font-display text-lg font-semibold",
            mode === "other" ? "bg-blueberry text-ink" : "bg-mint/15 text-mint",
          )}
        >
          {mode === "other" ? (
            <>
              Picking for: {active.name} <span className="font-sans text-base font-bold opacity-75">(by {self.name})</span>
            </>
          ) : (
            <>Picking for: you ({self.name})</>
          )}
        </p>
      </div>

      {/* ---------- menu grid ---------- */}
      <div className="px-4 pt-4">
        {state.items.length === 0 ? (
          <EmptyState emoji="🧊" title="The menu is empty">
            Ask the host to add some ice creams.
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4" aria-label={`Menu — picking for ${active.name}`}>
            {state.items.map((item, i) => {
              const pick = pickFor(active.id, item.party_item_id);
              return (
                <ItemCard
                  key={item.party_item_id}
                  item={item}
                  currency={state.party.currency}
                  qty={pick.qty}
                  note={pick.note}
                  forName={active.is_proxy ? active.name : "you"}
                  priority={i < 4}
                  onQty={(qty) => hook.setPick(active.id, item.party_item_id, { qty, note: qty === 0 ? null : pick.note })}
                  onEditNote={() => setNoteFor({ personId: active.id, itemId: item.party_item_id })}
                />
              );
            })}
          </ul>
        )}
      </div>

      {/* ---------- primary action: my picks ---------- */}
      <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-night via-night/95 to-transparent px-4 pb-safe pt-8">
        <div className="mx-auto max-w-5xl">
          <Button size="xl" className="w-full !justify-between" onClick={() => setSheet(true)}>
            <span>🧺 My picks{myQty ? ` · ${myQty}` : ""}</span>
            <span className="tabular-nums">
              {hook.isSaving ? <span className="mr-2 text-base opacity-70">saving…</span> : null}
              {formatMoney(myTotal, state.party.currency)}
            </span>
          </Button>
        </div>
      </div>

      <Modal open={sheet} onClose={() => setSheet(false)} title="My picks 🧺" variant="sheet">
        <MyPicksList
          state={state}
          groups={groups}
          onQty={(personId, itemId, qty, note) => hook.setPick(personId, itemId, { qty, note: qty === 0 ? null : note })}
          onEditNote={(personId, itemId) => setNoteFor({ personId, itemId })}
          onRemovePerson={(id, name) => setRemoving({ id, name })}
        />
        <div className="sticky bottom-0 mt-4 flex items-center justify-between gap-3 bg-vanilla pb-2 pt-3">
          <p className="font-display text-xl font-semibold text-ink">
            Total <span className="tabular-nums">{formatMoney(myTotal, state.party.currency)}</span>
          </p>
          <Button variant="mint" size="lg" onClick={() => setSheet(false)}>
            Keep picking
          </Button>
        </div>
      </Modal>

      <AddPersonDialog
        open={adding}
        onClose={() => setAdding(false)}
        myName={self.name}
        onAdd={async (name, allowDup) => {
          const res = await hook.addProxy(name, allowDup);
          if (res && res.status !== "duplicate_name") setActiveId(res.person_id);
          return res;
        }}
      />

      {noteFor && noteItem && notePerson ? (
        <NoteDialog
          key={`${noteFor.personId}:${noteFor.itemId}`}
          open
          onClose={() => setNoteFor(null)}
          itemName={noteItem.name}
          forName={notePerson.is_proxy ? notePerson.name : "you"}
          initial={pickFor(noteFor.personId, noteFor.itemId).note}
          onSave={(note) => {
            const cur = pickFor(noteFor.personId, noteFor.itemId);
            hook.setPick(noteFor.personId, noteFor.itemId, { qty: Math.max(cur.qty, 1), note });
          }}
        />
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return;
          const ok = await hook.removeProxy(removing.id);
          if (ok && activeId === removing.id) setActiveId(self.id);
          setRemoving(null);
        }}
        tone="danger"
        title={`Remove ${removing?.name ?? ""}?`}
        confirmLabel="Remove"
        cancelLabel="Keep"
      >
        Their picks will be removed too.
      </ConfirmDialog>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Locked                                                              */
/* ------------------------------------------------------------------ */
function Locked({ state, picks }: { state: PartyState; picks: Record<string, Pick> }) {
  const groups = useMemo(() => buildGroups(state, picks), [state, picks]);
  const total = sumMoney(groups.map((g) => g.total));
  const hasPicks = groups.some((g) => g.qty > 0);
  const handedOut = useMemo(() => {
    const s = new Set<string>();
    for (const g of groups) {
      const orders = state.orders.filter((o) => o.person_id === g.person.id);
      if (orders.length && orders.every((o) => o.is_handed_out)) s.add(g.person.id);
    }
    return s;
  }, [groups, state.orders]);
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current || state.party.status !== "locked") return;
    fired.current = true;
    const k = `scoop-run:celebrated:${state.party.id}`;
    try {
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, "1");
    } catch {
      /* ignore */
    }
    celebrate();
  }, [state.party.id, state.party.status]);

  const closed = state.party.status === "closed";

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pb-10 pt-6">
      <PartyHeader state={state} />
      <section className="flex flex-col items-center gap-2 text-center">
        <div aria-hidden className="animate-bob text-7xl">
          {closed ? "😋" : "🍦🏃"}
        </div>
        <h1 className="text-3xl font-bold sm:text-4xl">{closed ? "That's a wrap!" : "Picks locked!"}</h1>
        <p className="text-lg text-vanilla/80">
          {closed
            ? `Thanks ${state.party.sponsor_name} for the treat! 💝`
            : hasPicks
              ? "The ice cream is on its way 🍦🏃"
              : "Picking is closed, so you can look but not pick this time."}
        </p>
      </section>

      <section aria-labelledby="summary-h" className="rounded-[28px] bg-vanilla p-4 text-ink shadow-chunky sm:p-6">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="summary-h" className="text-2xl font-semibold">
            Your summary
          </h2>
          <p className="font-display text-xl font-semibold tabular-nums">{formatMoney(total, state.party.currency)}</p>
        </div>
        <MyPicksList state={state} groups={groups} readOnly handedOut={handedOut} />
      </section>
    </main>
  );
}
