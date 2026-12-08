"use client";

import { z } from "zod";

/** A participant's party session, kept in localStorage so a refresh doesn't log them out. */
const sessionSchema = z.object({
  partyId: z.uuid(),
  pin: z.string(),
  participantId: z.uuid(),
  personId: z.uuid(),
  token: z.string().length(64),
  name: z.string(),
});
export type ParticipantSession = z.infer<typeof sessionSchema>;

const KEY = (partyId: string) => `scoop-run:session:${partyId}`;
const PIN_KEY = (pin: string) => `scoop-run:pin:${pin}`;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function saveSession(s: ParticipantSession): void {
  try {
    window.localStorage.setItem(KEY(s.partyId), JSON.stringify(s));
    window.localStorage.setItem(PIN_KEY(s.pin), s.partyId);
  } catch {
    /* private mode / storage full: the session simply won't survive a refresh */
  }
}

export function loadSession(partyId: string): ParticipantSession | null {
  const raw = read(KEY(partyId));
  if (!raw) return null;
  try {
    const parsed = sessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function findSessionByPin(pin: string): ParticipantSession | null {
  const partyId = read(PIN_KEY(pin));
  return partyId ? loadSession(partyId) : null;
}

export function clearSession(partyId: string): void {
  const s = loadSession(partyId);
  try {
    window.localStorage.removeItem(KEY(partyId));
    if (s) window.localStorage.removeItem(PIN_KEY(s.pin));
  } catch {
    /* ignore */
  }
}
