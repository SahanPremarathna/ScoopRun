import { z } from "zod";

/* ---------- shared input schemas (mirror the SQL checks) ---------- */

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

export const pinSchema = z
  .string()
  .transform((s) => s.replace(/\D/g, ""))
  .pipe(z.string().length(6, "The PIN has 6 digits"));

export const personNameSchema = z
  .string()
  .transform(collapse)
  .pipe(z.string().min(1, "Please enter a name").max(40, "That name is a bit long (max 40)"));

export const noteSchema = z
  .string()
  .transform(collapse)
  .pipe(z.string().max(140, "Keep notes under 140 characters"));

export const qtySchema = z.number().int().min(0).max(20);

export const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code, e.g. LKR");

const money = (label: string) =>
  z
    .number({ error: `${label} must be a number` })
    .min(0, `${label} can't be negative`)
    .max(999999.99, `${label} is too large`)
    .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, {
      message: `${label} can have at most 2 decimals`,
    });

export const SUGGESTED_TAGS = ["cone", "cup", "stick", "family pack"] as const;

export const menuItemSchema = z.object({
  name: z.string().transform(collapse).pipe(z.string().min(1, "Give it a name").max(60, "Max 60 characters")),
  price: money("Price"),
  tags: z
    .array(z.string().transform(collapse).pipe(z.string().min(1).max(24)))
    .max(8, "Up to 8 tags"),
});
export type MenuItemInput = z.infer<typeof menuItemSchema>;

export const partyFormSchema = z.object({
  title: z.string().transform(collapse).pipe(z.string().max(60, "Max 60 characters")),
  sponsorName: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(1, "Who's paying? 💸").max(60, "Max 60 characters")),
  sponsorBudget: money("Budget").nullable(),
  currency: currencySchema,
  items: z
    .array(z.object({ menu_item_id: z.uuid(), price_override: money("Price").nullable() }))
    .min(1, "Pick at least one ice cream for the menu"),
});
export type PartyFormInput = z.infer<typeof partyFormSchema>;

export const emailSchema = z.email("That doesn't look like an email address");

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "That password is too long (max 72)");

/** Parses a user-typed money string ("1,500.50") into a number, null when empty, NaN when invalid. */
export function parseMoneyInput(raw: string): number | null {
  const cleaned = raw.replace(/[,\s]/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

/* ---------- RPC response schemas ---------- */

export const partyStatusSchema = z.enum(["lobby", "picking", "locked", "closed"]);

export const peekSchema = z
  .object({ title: z.string().nullable(), sponsor_name: z.string(), status: partyStatusSchema })
  .nullable();

export const joinResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("joined"),
    party_id: z.uuid(),
    participant_id: z.uuid(),
    person_id: z.uuid(),
    session_token: z.string().length(64),
  }),
  z.object({
    status: z.literal("duplicate_name"),
    name: z.string(),
    is_proxy: z.boolean(),
    picked_by: z.string().nullable(),
  }),
]);
export type JoinResult = z.infer<typeof joinResultSchema>;

export const proxyResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("added"), person_id: z.uuid(), name: z.string() }),
  z.object({ status: z.literal("exists"), person_id: z.uuid(), name: z.string() }),
  z.object({
    status: z.literal("duplicate_name"),
    name: z.string(),
    is_proxy: z.boolean(),
    picked_by: z.string().nullable(),
  }),
]);
export type ProxyResult = z.infer<typeof proxyResultSchema>;

export const partyStateSchema = z.object({
  party: z.object({
    id: z.uuid(),
    pin: z.string(),
    title: z.string().nullable(),
    currency: z.string(),
    sponsor_name: z.string(),
    status: partyStatusSchema,
  }),
  me: z.object({
    participant_id: z.uuid(),
    display_name: z.string(),
    // nullish: tolerate a database that has not run the confirm migration yet
    confirmed_at: z.string().nullish(),
  }),
  items: z.array(
    z.object({
      party_item_id: z.uuid(),
      name: z.string(),
      image_path: z.string().nullable(),
      tags: z.array(z.string()),
      price: z.number(),
      is_sold_out: z.boolean(),
    }),
  ),
  people: z.array(z.object({ id: z.uuid(), name: z.string(), is_proxy: z.boolean() })),
  orders: z.array(
    z.object({
      id: z.uuid(),
      person_id: z.uuid(),
      party_item_id: z.uuid(),
      qty: z.number().int(),
      note: z.string().nullable(),
      is_handed_out: z.boolean(),
    }),
  ),
  roster: z.array(z.string()),
});
export type PartyState = z.infer<typeof partyStateSchema>;
export type PartyMenuItem = PartyState["items"][number];
export type PartyPerson = PartyState["people"][number];
