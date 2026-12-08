# Scoop-Run 🍦

A small, Kahoot-inspired web app for office ice cream runs. It replaces the paper slip.

- The **host** starts a party and shares a 6-digit PIN or QR code.
- Everyone **joins with a PIN and their real name**, with no account, and picks **one treat** from a photo menu (tap another to switch). They can also pick **for someone else** (the boss, an absent colleague), who gets one treat too.
- When they're happy, they tap **Confirm my pick ✅** and get a **thank-you card**. They can still change their mind until the host locks.
- The host sees who is ✅ confirmed, 🍦 picked but not confirmed, or 🤔 still choosing.
- The host watches the **running total against the sponsor's budget** live, **locks picks**, then uses the **shopping list** (with checkboxes and the change expected) and the **hand-out list** (by person, with "picked by X" labels).
- Finished parties stay in **history** (read-only), with a **"Same as last time"** button.

Stack: Next.js 16 (App Router, Cache Components) · TypeScript (strict) · Tailwind CSS v4 · Supabase (Postgres, RLS, Storage, Realtime, Auth) · zod.

---

## 1. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. **Run the migration.** Use either option:
   - **SQL editor:** run each file in [`supabase/migrations/`](supabase/migrations/) in name order (`…000000_init.sql`, `…010000_fix_host_delete.sql`, `…020000_one_treat_and_confirm.sql`).
   - **CLI:** `npx supabase login`, then `npx supabase link --project-ref <ref>`, then `npx supabase db push`.

   This creates the tables, Row Level Security policies, the participant RPCs, the realtime triggers, and the public `menu-images` storage bucket with per-host write policies.
3. **Auth → URL configuration:**
   - Site URL: `http://localhost:3000` locally, your Vercel URL in production.
   - Redirect URLs: add `http://localhost:3000/auth/callback` and `https://<your-app>.vercel.app/auth/callback`.
4. **Auth → Providers → Email:** keep Email enabled and **turn OFF "Confirm email"**. Hosts sign in with **email + password**, so Supabase never needs to send an email (and its mailer rate limit never applies).
5. **Realtime → Settings:** make sure *public* channels are allowed (this is the default). The app only receives payload-free "something changed" signals on `party:<uuid>` and then refetches through RLS or RPC, so no data travels over the socket.

> **Who can be a host?** Anyone who creates an account on `/auth/login`. To restrict hosting, turn off sign-ups (Auth → Providers → Email → "Allow new users to sign up") and create hosts with `npm run host-password` (below) or from the dashboard.

## 2. Run locally

```bash
cp .env.example .env.local   # then fill in the values
npm install
npm run dev                  # http://localhost:3000
```

| Variable | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API | required |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API | required (the publishable/anon key) |
| `NEXT_PUBLIC_SITE_URL` | your app URL | used for share links and the seed output |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API | **seed script only**. Never add it to Vercel's client env. |
| `SEED_HOST_EMAIL` | you | the email you'll sign in with as host |

### Seed demo data

```bash
npm run seed
```

This creates (or reuses) the host user `SEED_HOST_EMAIL`, uploads **8 sample ice creams** (cute generated placeholder art, WebP), and creates a **demo party** in *picking*. Four people join: Nimali picks for "Mr. Samith" as a proxy, Nimali and Kasun confirm, Dilini has picked but not confirmed, and Tharindu is still choosing. It runs through the same RLS policies and RPCs as the app. The seed account has no password yet. Give it one with `npm run host-password -- <SEED_HOST_EMAIL> "<password>"`, then sign in at `/auth/login`.

### Host accounts and passwords (local admin scripts)

```bash
npm run host-password -- you@company.com "new-password"   # set or reset a password (creates the host if needed)
npm run host-link -- you@company.com                      # one-time sign-in link, no email sent
```

Both need the secret key, so they only work on your machine. Use `host-password` for accounts created before passwords existed, or when a host forgets their password (there is no email-based reset).

`npm run seed -- --preview ./out` only renders the placeholder art to PNG/WebP, without touching Supabase.

### Checks

```bash
npm run typecheck   # tsc --noEmit (strict + noUncheckedIndexedAccess)
npm run lint
npm run test:db     # runs the migrations on PGlite and checks RLS, grants, RPCs, one-treat, confirm and locking
npm run build
```

`test:db` needs no Docker. It runs the real migration on an in-process Postgres with small stand-ins for Supabase's `auth`, `realtime` and `storage` schemas.

## 3. Deploy to Vercel

1. Push the repo to GitHub, then on Vercel choose **New Project → Import**. The framework is detected as Next.js.
2. Add these environment variables (Production and Preview): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_SITE_URL=https://<your-app>.vercel.app`.
3. Deploy.
4. Back in Supabase, set **Site URL** and add **`https://<your-app>.vercel.app/auth/callback`** to Redirect URLs (see step 1.3).
5. Optional: add a custom domain, then update `NEXT_PUBLIC_SITE_URL` and the Supabase URLs to match.

---

## How it works

### Security model

| Who | How they talk to the DB | What stops abuse |
| --- | --- | --- |
| **Host** (Supabase Auth) | Tables directly via `supabase-js` | RLS (`host_id = auth.uid()`), plus **column-level grants**. A host can't write `pin`, `host_id`, `base_price`, or an order's item/person, for example. |
| **Participant** (anon) | **Only** `SECURITY DEFINER` RPCs: `peek_party`, `join_party`, `get_party_state`, `set_order`, `confirm_picks`, `add_proxy_person`, `remove_proxy_person` | No table grants at all. Each RPC checks a 32-byte session token; only its SHA-256 hash is stored. Participants can pick only for people they created. |

**"Locked" is enforced on the server** in three places:
1. `set_order` and the proxy RPCs row-lock the party (`FOR SHARE`), so a pick can't sneak in while the host is locking.
2. A guard trigger on `orders` and `party_items` blocks non-host writes unless the party is `picking`, and blocks every write to `closed` parties.
3. A state-machine trigger on `parties` allows only `lobby → picking → locked ⇄ picking` and `any → closed`. Closed is final, and closing frees the PIN.

**Storage:** the `menu-images` bucket is publicly readable, but a host can only upload, update or delete objects under `<their uid>/…`.

### Data model

`hosts` (1:1 with `auth.users`), `menu_items` (the reusable library), `parties` (the PIN is unique among non-closed parties), and `party_items`. The `party_items` table stores a `base_price` **snapshot** plus an optional `price_override`, so later library price changes don't rewrite history.

The other tables are `participants` (hashed `session_token_hash`), `people` (each participant gets one "self" person; proxies are extra rows) and `orders`. Each order stores `person_id`, which gives **for_name**, and `picked_by_participant_id`, which gives **picked_by**. The `party_order_lines` view joins these together for the host.

### Realtime and offline handling

`usePartyChannel` subscribes to `party:<id>` and runs a debounced refetch on each signal. It also refetches on every (re)subscribe, on tab focus, and on the browser's `online` event, so nothing is missed after a dropped connection.

Participant picks are **optimistic**. Quick taps on different ice creams are combined per person, so only the last choice is sent, and a refetch never overwrites a pick that is still being sent. Confirming first sends anything still waiting. A participant's session lives in `localStorage`, so a refresh keeps them in the party.

### Project layout

```
supabase/migrations/…_init.sql   schema · RLS · RPCs · triggers · storage
supabase/tests/                  PGlite migration test (npm run test:db)
scripts/seed.ts                  demo data + placeholder art
src/proxy.ts                     session refresh + /host guard (Next 16 "middleware")
src/app/                         routes: /, /join, /join/[pin], /play/[partyId],
                                 /auth/login, /auth/callback, /host, /host/menu,
                                 /host/new, /host/party/[id]
src/components/ui/               Button, Field, Modal/Sheet, Toaster, QtyStepper, …
src/components/host/             menu library, new-party form, lobby/dashboard/lists
src/components/participant/      PIN/name entry, picker, My picks, locked screen
src/hooks/                       usePartyChannel, useHostParty, useParticipantParty
src/lib/                         zod schemas, typed RPC wrappers, money, image compression
```

### Notes and limits

- Images are resized in the browser to at most 1200 px and encoded as WebP (JPEG on browsers that can't encode WebP) before upload, so `next/image` runs with `unoptimized`.
- `src/types/database.ts` is hand-written to match the migration. Regenerate it with `npm run db:types` after linking a project.
- **One treat per person** is enforced by the database for every write path: `set_order` swaps the old pick for the new one (with the person row-locked, so two quick taps can't both win), and a trigger refuses a second order or a quantity above 1. Changing a pick clears the participant's confirmation. Parties from before this rule keep their old quantities.
- Limits per party: 300 participants, 10 proxies per participant, one treat per person, 140-character notes.
- Accessibility: every input has a label, focus rings are visible, dialogs are native `<dialog>` elements (focus trap, Esc to close), and status is always shown with text or an icon as well as colour. Animations are short and switch off under `prefers-reduced-motion`.
