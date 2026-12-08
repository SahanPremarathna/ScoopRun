"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addProxyPerson,
  confirmPicks,
  getPartyState,
  removeProxyPerson,
  setOrder,
  toAppError,
  type AppError,
} from "@/lib/rpc";
import { clearSession, loadSession, type ParticipantSession } from "@/lib/session";
import type { PartyState, ProxyResult } from "@/lib/schemas";
import { toast } from "@/components/ui/Toaster";
import { usePartyChannel } from "./usePartyChannel";

export type Pick = { qty: number; note: string | null };
/** What we still have to tell the server about one person's single treat. */
type PendingPick = { itemId: string; qty: 0 | 1; note: string | null };

const key = (personId: string, itemId: string) => `${personId}:${itemId}`;
const same = (a: PendingPick | undefined, b: PendingPick | undefined) =>
  !!a && !!b && a.itemId === b.itemId && a.qty === b.qty && a.note === b.note;
const SEND_DELAY = 250;

type Phase =
  | { kind: "loading" }
  | { kind: "no-session" }
  | { kind: "expired" }
  | { kind: "error"; error: AppError }
  | { kind: "ready" };

/**
 * Participant state for one party: server snapshot + optimistic picks.
 * Everyone gets ONE treat, so pending changes are kept per person: tapping
 * several ice creams quickly only sends the last one, and a person's sends
 * always go out in order (the server swaps the old pick for the new one).
 * Realtime refetches never overwrite picks still in flight.
 */
export function useParticipantParty(partyId: string) {
  const [session, setSession] = useState<ParticipantSession | null | undefined>(undefined);
  const [state, setState] = useState<PartyState | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [pending, setPending] = useState<Record<string, PendingPick>>({});
  const [confirming, setConfirming] = useState(false);

  const pendingRef = useRef<Record<string, PendingPick>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const inflight = useRef(new Map<string, Promise<void>>());
  const flushRef = useRef<(personId: string) => Promise<void>>(async () => {});

  // localStorage is browser-only → read after mount (avoids hydration mismatch).
  useEffect(() => {
    const s = loadSession(partyId);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once on mount
    setSession(s);
    if (!s) setPhase({ kind: "no-session" });
  }, [partyId]);

  const refresh = useCallback(async () => {
    if (!session) return;
    try {
      const next = await getPartyState(partyId, session.token);
      setState(next);
      setPhase({ kind: "ready" });
    } catch (e) {
      const err = toAppError(e);
      if (err.code === "invalid_session") {
        clearSession(partyId);
        setPhase({ kind: "expired" });
      } else {
        setPhase((p) => (p.kind === "ready" ? p : { kind: "error", error: err }));
        if (err.code === "network") toast(err.message, "error");
      }
    }
  }, [partyId, session]);

  const connection = usePartyChannel(session ? partyId : null, refresh);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch; state is set after the await
    void refresh();
  }, [refresh]);

  /* ---------------- picks (server ⊕ pending) ---------------- */
  const picks = useMemo(() => {
    const m: Record<string, Pick> = {};
    for (const o of state?.orders ?? []) m[key(o.person_id, o.party_item_id)] = { qty: o.qty, note: o.note };
    for (const [personId, v] of Object.entries(pending)) {
      for (const k of Object.keys(m)) if (k.startsWith(`${personId}:`)) delete m[k];
      if (v.qty > 0) m[key(personId, v.itemId)] = { qty: 1, note: v.note };
    }
    return m;
  }, [state, pending]);

  const flush = useCallback(
    (personId: string): Promise<void> => {
      if (!session) return Promise.resolve();
      const running = inflight.current.get(personId);
      if (running) return running; // the `finally` below picks up newer values
      const want = pendingRef.current[personId];
      if (!want) return Promise.resolve();

      const run = (async () => {
        try {
          await setOrder({ partyId, token: session.token, personId, partyItemId: want.itemId, qty: want.qty, note: want.note });
          // Fetch first, then drop the overlay → no flicker back to the old value.
          if (same(pendingRef.current[personId], want)) {
            await refresh();
            if (same(pendingRef.current[personId], want)) {
              delete pendingRef.current[personId];
              setPending({ ...pendingRef.current });
            }
          }
        } catch (e) {
          toast(toAppError(e).message, "error");
          if (same(pendingRef.current[personId], want)) {
            delete pendingRef.current[personId];
            setPending({ ...pendingRef.current });
          }
          void refresh();
        } finally {
          inflight.current.delete(personId);
        }
        // A newer choice arrived while we were sending → send it too.
        const latest = pendingRef.current[personId];
        if (latest && !same(latest, want)) await flushRef.current(personId);
      })();
      inflight.current.set(personId, run);
      return run;
    },
    [partyId, session, refresh],
  );
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  /** qty 1 picks (or swaps to) this item for the person; qty 0 removes it. */
  const setPick = useCallback(
    (personId: string, itemId: string, next: Pick) => {
      const p: PendingPick = { itemId, qty: next.qty > 0 ? 1 : 0, note: next.qty > 0 ? next.note : null };
      pendingRef.current = { ...pendingRef.current, [personId]: p };
      setPending(pendingRef.current);
      clearTimeout(timers.current.get(personId));
      timers.current.set(
        personId,
        setTimeout(() => void flush(personId), SEND_DELAY),
      );
    },
    [flush],
  );

  /** Send everything that is still waiting, and wait for it. */
  const flushAll = useCallback(async () => {
    for (let round = 0; round < 5; round++) {
      const ids = new Set([...Object.keys(pendingRef.current), ...inflight.current.keys()]);
      if (ids.size === 0) return;
      for (const id of ids) clearTimeout(timers.current.get(id));
      await Promise.all([...ids].map((id) => flush(id)));
    }
  }, [flush]);

  // Flush anything pending when the tab is being hidden / closed.
  useEffect(() => {
    const t = timers.current;
    const onHide = () => {
      if (document.visibilityState === "hidden") void flushAll();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      for (const id of t.values()) clearTimeout(id);
    };
  }, [flushAll]);

  /* ---------------- confirm ---------------- */
  /** "I'm done" (true) or "let me change it" (false). Any later pick change un-confirms on the server. */
  const confirm = useCallback(
    async (confirmed: boolean) => {
      if (!session) return false;
      setConfirming(true);
      try {
        if (confirmed) await flushAll();
        await confirmPicks(partyId, session.token, confirmed);
        await refresh();
        return true;
      } catch (e) {
        toast(toAppError(e).message, "error");
        void refresh();
        return false;
      } finally {
        setConfirming(false);
      }
    },
    [partyId, session, refresh, flushAll],
  );

  /* ---------------- proxies ---------------- */
  const addProxy = useCallback(
    async (name: string, allowDuplicate = false): Promise<ProxyResult | null> => {
      if (!session) return null;
      try {
        const res = await addProxyPerson(partyId, session.token, name, allowDuplicate);
        if (res.status !== "duplicate_name") await refresh();
        return res;
      } catch (e) {
        toast(toAppError(e).message, "error");
        return null;
      }
    },
    [partyId, session, refresh],
  );

  const removeProxy = useCallback(
    async (personId: string) => {
      if (!session) return false;
      try {
        await removeProxyPerson(partyId, session.token, personId);
        await refresh();
        return true;
      } catch (e) {
        toast(toAppError(e).message, "error");
        return false;
      }
    },
    [partyId, session, refresh],
  );

  const isSaving = Object.keys(pending).length > 0;
  const isConfirmed = Boolean(state?.me.confirmed_at);

  return {
    session,
    state,
    phase,
    connection,
    picks,
    setPick,
    addProxy,
    removeProxy,
    refresh,
    isSaving,
    isConfirmed,
    confirming,
    confirm,
  };
}
