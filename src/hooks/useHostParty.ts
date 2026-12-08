"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { toAppError } from "@/lib/rpc";
import type { Line } from "@/lib/tally";
import type { Tables } from "@/types/database";
import { toast } from "@/components/ui/Toaster";
import { usePartyChannel, type ConnectionState } from "./usePartyChannel";

export type HostPartyItem = Tables<"party_items"> & {
  menu_items: { name: string; image_path: string | null; tags: string[] } | null;
};
export type HostParticipant = Pick<Tables<"participants">, "id" | "display_name" | "joined_at" | "confirmed_at">;

export type HostPartyData = {
  party: Tables<"parties">;
  items: HostPartyItem[];
  participants: HostParticipant[];
  people: Tables<"people">[];
  lines: Line[];
};

/**
 * Loads everything the host needs for one party and keeps it live.
 * `mutate` applies an optimistic local change, runs the request, and
 * rolls back (via refetch) with a friendly toast if it fails.
 */
export function useHostParty(partyId: string) {
  const [data, setData] = useState<HostPartyData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const inflight = useRef(0);
  const stale = useRef(false);

  const load = useCallback(async () => {
    // Don't clobber optimistic state while a mutation is still in flight.
    if (inflight.current > 0) {
      stale.current = true;
      return;
    }
    const supabase = supabaseBrowser();
    const [party, items, participants, people, lines] = await Promise.all([
      supabase.from("parties").select("*").eq("id", partyId).maybeSingle(),
      supabase.from("party_items").select("*, menu_items(name, image_path, tags)").eq("party_id", partyId).order("sort_order"),
      supabase.from("participants").select("id, display_name, joined_at, confirmed_at").eq("party_id", partyId).order("joined_at"),
      supabase.from("people").select("*").eq("party_id", partyId).order("created_at"),
      supabase.from("party_order_lines").select("*").eq("party_id", partyId).order("created_at"),
    ]);
    const err = party.error ?? items.error ?? participants.error ?? people.error ?? lines.error;
    if (err) {
      toast(toAppError(err).message, "error");
      return;
    }
    if (!party.data) {
      setNotFound(true);
      return;
    }
    setData({
      party: party.data,
      items: (items.data ?? []) as HostPartyItem[],
      participants: participants.data ?? [],
      people: people.data ?? [],
      lines: lines.data ?? [],
    });
  }, [partyId]);

  const connection: ConnectionState = usePartyChannel(partyId, load);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch; state is set after the await
    void load();
  }, [load]);

  const mutate = useCallback(
    async (optimistic: (d: HostPartyData) => HostPartyData, request: () => PromiseLike<{ error: unknown }>) => {
      setData((d) => (d ? optimistic(d) : d));
      inflight.current++;
      let failed = false;
      try {
        const { error } = await request();
        if (error) {
          failed = true;
          toast(toAppError(error).message, "error");
        }
      } catch (e) {
        failed = true;
        toast(toAppError(e).message, "error");
      } finally {
        inflight.current--;
      }
      if (inflight.current === 0 && (failed || stale.current)) {
        stale.current = false;
        await load();
      }
      return !failed;
    },
    [load],
  );

  return { data, notFound, connection, reload: load, mutate };
}
