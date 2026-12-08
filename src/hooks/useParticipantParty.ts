"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addProxyPerson,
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
const key = (personId: string, itemId: string) => `${personId}:${itemId}`;
const SEND_DELAY = 300;

type Phase =
  | { kind: "loading" }
  | { kind: "no-session" }
  | { kind: "expired" }
  | { kind: "error"; error: AppError }
  | { kind: "ready" };

/**
 * Participant state for one party: server snapshot + optimistic picks.
 * Rapid taps on +/− are coalesced per (person, item) and sent once the
 * user pauses; Realtime refetches never overwrite picks still in flight.
 */
export function useParticipantParty(partyId: string) {
  const [session, setSession] = useState<ParticipantSession | null | undefined>(undefined);
  const [state, setState] = useState<PartyState | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [pending, setPending] = useState<Record<string, Pick>>({});

  const pendingRef = useRef<Record<string, Pick>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const sending = useRef(new Set<string>());
  const flushRef = useRef<(k: string) => Promise<void>>(async () => {});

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
    for (const [k, v] of Object.entries(pending)) {
      if (v.qty > 0) m[k] = v;
      else delete m[k];
    }
    return m;
  }, [state, pending]);

  const flush = useCallback(
    async (k: string) => {
      if (!session || sending.current.has(k)) return;
      const want = pendingRef.current[k];
      if (!want) return;
      const [personId, itemId] = k.split(":") as [string, string];
      sending.current.add(k);
      try {
        await setOrder({ partyId, token: session.token, personId, partyItemId: itemId, qty: want.qty, note: want.note });
        const now = pendingRef.current[k];
        // Fetch first, then drop the overlay → no flicker back to the old value.
        if (now && now.qty === want.qty && now.note === want.note) {
          await refresh();
          delete pendingRef.current[k];
          setPending({ ...pendingRef.current });
        }
      } catch (e) {
        const err = toAppError(e);
        toast(err.message, "error");
        delete pendingRef.current[k];
        setPending({ ...pendingRef.current });
        void refresh();
      } finally {
        sending.current.delete(k);
        // A newer value arrived while we were sending → send it too.
        const latest = pendingRef.current[k];
        if (latest && (latest.qty !== want.qty || latest.note !== want.note)) void flushRef.current(k);
      }
    },
    [partyId, session, refresh],
  );
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const setPick = useCallback(
    (personId: string, itemId: string, next: Pick) => {
      const k = key(personId, itemId);
      pendingRef.current = { ...pendingRef.current, [k]: next };
      setPending(pendingRef.current);
      clearTimeout(timers.current.get(k));
      timers.current.set(
        k,
        setTimeout(() => void flush(k), SEND_DELAY),
      );
    },
    [flush],
  );

  // Flush anything pending when the tab is being hidden / closed.
  useEffect(() => {
    const t = timers.current;
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      for (const k of Object.keys(pendingRef.current)) {
        clearTimeout(t.get(k));
        void flush(k);
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      for (const id of t.values()) clearTimeout(id);
    };
  }, [flush]);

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

  return { session, state, phase, connection, picks, setPick, addProxy, removeProxy, refresh, isSaving };
}
