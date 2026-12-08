"use client";

import type { PostgrestError } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/browser";
import {
  joinResultSchema,
  partyStateSchema,
  peekSchema,
  proxyResultSchema,
  type JoinResult,
  type PartyState,
  type ProxyResult,
} from "@/lib/schemas";

/** Error codes raised by the SQL functions/triggers → friendly copy. */
const FRIENDLY: Record<string, string> = {
  invalid_pin: "That PIN doesn't look right — it has 6 digits.",
  party_not_found: "No party with that PIN 🤔 Double-check with your host.",
  party_full: "This party is full!",
  invalid_name: "Please enter a name (max 40 characters).",
  invalid_session: "Your session expired — please join again.",
  party_not_open: "Picking is closed right now.",
  party_closed: "This party is over.",
  not_your_person: "You can only pick for people you added.",
  item_not_found: "That ice cream isn't on today's menu.",
  sold_out: "Sorry — that one just sold out! 😢",
  invalid_qty: "Max 20 of one thing, please 😄",
  one_treat_only: "One treat each! Tap another ice cream to switch.",
  nothing_picked: "Pick an ice cream first 🍦",
  invalid_note: "Keep the note under 140 characters.",
  too_many_proxies: "That's a lot of people! Max 10 per person.",
  invalid_status_transition: "That step isn't possible right now.",
  pin_exhausted: "Couldn't generate a PIN — please try again.",
  no_items: "Pick at least one ice cream for the menu.",
  not_authenticated: "Please sign in again.",
};

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const raw =
    typeof err === "object" && err !== null && "message" in err
      ? String((err as { message: unknown }).message)
      : String(err);
  const code = Object.keys(FRIENDLY).find((k) => raw.includes(k));
  if (code) return new AppError(code, FRIENDLY[code]!);
  if (/fetch|network|Failed to fetch|NetworkError/i.test(raw)) {
    return new AppError("network", "Connection hiccup — check your Wi-Fi and try again.");
  }
  return new AppError("unknown", "Something went wrong. Please try again.");
}

function unwrap<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw toAppError(res.error);
  return res.data as T;
}

const db = () => supabaseBrowser();

export async function peekParty(pin: string) {
  return peekSchema.parse(unwrap(await db().rpc("peek_party", { p_pin: pin })));
}

export async function joinParty(pin: string, name: string, allowDuplicate = false): Promise<JoinResult> {
  return joinResultSchema.parse(
    unwrap(await db().rpc("join_party", { p_pin: pin, p_name: name, p_allow_duplicate: allowDuplicate })),
  );
}

export async function getPartyState(partyId: string, token: string): Promise<PartyState> {
  return partyStateSchema.parse(unwrap(await db().rpc("get_party_state", { p_party_id: partyId, p_token: token })));
}

export async function addProxyPerson(
  partyId: string,
  token: string,
  name: string,
  allowDuplicate = false,
): Promise<ProxyResult> {
  return proxyResultSchema.parse(
    unwrap(
      await db().rpc("add_proxy_person", {
        p_party_id: partyId,
        p_token: token,
        p_name: name,
        p_allow_duplicate: allowDuplicate,
      }),
    ),
  );
}

export async function removeProxyPerson(partyId: string, token: string, personId: string): Promise<void> {
  unwrap(await db().rpc("remove_proxy_person", { p_party_id: partyId, p_token: token, p_person_id: personId }));
}

export async function setOrder(args: {
  partyId: string;
  token: string;
  personId: string;
  partyItemId: string;
  qty: number;
  note: string | null;
}): Promise<void> {
  unwrap(
    await db().rpc("set_order", {
      p_party_id: args.partyId,
      p_token: args.token,
      p_person_id: args.personId,
      p_party_item_id: args.partyItemId,
      p_qty: args.qty,
      p_note: args.note,
    }),
  );
}

/** Mark "I'm done picking" (or undo it). Returns the new confirmed_at (null when undone). */
export async function confirmPicks(partyId: string, token: string, confirmed = true): Promise<string | null> {
  const res = unwrap(
    await db().rpc("confirm_picks", { p_party_id: partyId, p_token: token, p_confirmed: confirmed }),
  ) as { confirmed_at?: string | null } | null;
  return res?.confirmed_at ?? null;
}
