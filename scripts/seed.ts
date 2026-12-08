/**
 * Seeds Scoop-Run with ~8 sample ice creams (generated placeholder art) and a demo party.
 *
 *   npm run seed
 *
 * Needs .env.local with NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
 * SUPABASE_SERVICE_ROLE_KEY and SEED_HOST_EMAIL (the email you'll sign in with).
 *
 * It goes through the real paths: the host is signed in (via an admin-generated
 * magic link), so RLS + create_party are exercised; participants join and pick
 * with the anon key through the same RPCs the app uses.
 */
import { config } from "dotenv";
import sharp from "sharp";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

config({ path: ".env.local" });
config();

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`✖ Missing ${name} (set it in .env.local)`);
    process.exit(1);
  }
  return v;
}

const PREVIEW = process.argv.indexOf("--preview");
const URL_ = PREVIEW > 0 ? "" : need("NEXT_PUBLIC_SUPABASE_URL");
const ANON = PREVIEW > 0 ? "" : need("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const SERVICE = PREVIEW > 0 ? "" : need("SUPABASE_SERVICE_ROLE_KEY");
const HOST_EMAIL = PREVIEW > 0 ? "" : need("SEED_HOST_EMAIL");
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } } as const;

/* ------------------------------------------------------------------ */
/* Placeholder art                                                     */
/* ------------------------------------------------------------------ */
type Kind = "cone" | "cup" | "stick" | "tub";
type Sample = { name: string; price: number; tags: string[]; kind: Kind; bg: string; scoop: string[]; accent: string };

const SAMPLES: Sample[] = [
  { name: "Chocolate Cone", price: 250, tags: ["cone"], kind: "cone", bg: "#ffd9e6", scoop: ["#6b3f2a"], accent: "#ff8fb8" },
  { name: "Strawberry Cone", price: 250, tags: ["cone"], kind: "cone", bg: "#d9f7ec", scoop: ["#ff8fb8"], accent: "#e2558e" },
  { name: "Blueberry Swirl Double", price: 320, tags: ["cone"], kind: "cone", bg: "#fff1c9", scoop: ["#9aa8ff", "#ffb6d0"], accent: "#5a67e8" },
  { name: "Vanilla Cup", price: 180, tags: ["cup"], kind: "cup", bg: "#e3e7ff", scoop: ["#fff5dc"], accent: "#ff8fb8" },
  { name: "Mint Choc Chip Cup", price: 220, tags: ["cup"], kind: "cup", bg: "#ffe0ec", scoop: ["#7ee6c5"], accent: "#5b3423" },
  { name: "Mango Stick", price: 150, tags: ["stick"], kind: "stick", bg: "#dff8ef", scoop: ["#ffc95e"], accent: "#ff9f43" },
  { name: "Choc Bar", price: 200, tags: ["stick"], kind: "stick", bg: "#fff1c9", scoop: ["#5b3423"], accent: "#a7765c" },
  { name: "Neapolitan Family Pack", price: 1450, tags: ["family pack"], kind: "tub", bg: "#e3e7ff", scoop: ["#5b3423", "#fff5dc", "#ff8fb8"], accent: "#e2558e" },
];

function sprinkles(seed: number): string {
  const colors = ["#ff8fb8", "#7ee6c5", "#9aa8ff", "#ffc95e", "#ffffff"];
  let out = "";
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 26; i++) {
    const x = 60 + rnd() * 680;
    const y = 60 + rnd() * 680;
    const r = rnd() * 180;
    out += `<rect x="${x}" y="${y}" width="22" height="7" rx="3.5" fill="${colors[i % colors.length]}" opacity="0.75" transform="rotate(${r} ${x} ${y})"/>`;
  }
  return out;
}

function art(s: Sample, i: number): string {
  const [a, b, c] = [s.scoop[0]!, s.scoop[1] ?? s.scoop[0]!, s.scoop[2] ?? s.scoop[0]!];
  const hex = (s.kind === "cup" ? s.accent : s.kind === "tub" ? b : a).replace("#", "");
  const lum = (parseInt(hex.slice(0, 2), 16) * 299 + parseInt(hex.slice(2, 4), 16) * 587 + parseInt(hex.slice(4, 6), 16) * 114) / 1000;
  const ink = lum < 110 ? "#fff5dc" : "#2a1a3e";
  const face = (cx: number, cy: number) =>
    `<circle cx="${cx - 38}" cy="${cy}" r="11" fill="${ink}"/><circle cx="${cx + 38}" cy="${cy}" r="11" fill="${ink}"/>` +
    `<circle cx="${cx - 34}" cy="${cy - 4}" r="4" fill="#fff"/><circle cx="${cx + 42}" cy="${cy - 4}" r="4" fill="#fff"/>` +
    `<path d="M ${cx - 20} ${cy + 22} Q ${cx} ${cy + 42} ${cx + 20} ${cy + 22}" stroke="${ink}" stroke-width="8" fill="none" stroke-linecap="round"/>` +
    `<ellipse cx="${cx - 64}" cy="${cy + 24}" rx="18" ry="11" fill="#ff8fb8" opacity="0.7"/><ellipse cx="${cx + 64}" cy="${cy + 24}" rx="18" ry="11" fill="#ff8fb8" opacity="0.7"/>`;

  let body = "";
  if (s.kind === "cone") {
    const double = s.scoop.length > 1;
    body =
      `<path d="M270 400 L400 720 L530 400 Z" fill="#e8b46a" stroke="#c98d3f" stroke-width="10" stroke-linejoin="round"/>` +
      `<g stroke="#c98d3f" stroke-width="7" opacity="0.8"><path d="M300 450 L470 560"/><path d="M330 520 L450 600"/><path d="M500 450 L330 560"/><path d="M470 520 L350 600"/></g>` +
      (double ? `<circle cx="400" cy="250" r="125" fill="${b}"/>` : "") +
      `<circle cx="400" cy="${double ? 360 : 330}" r="140" fill="${a}"/>` +
      `<path d="M262 ${double ? 380 : 350} q 30 50 60 0 q 30 60 60 0 q 30 45 60 0 q 30 55 60 0 q 25 40 46 -10" fill="${a}"/>` +
      face(400, double ? 350 : 320);
  } else if (s.kind === "cup") {
    body =
      `<path d="M230 420 L280 700 L520 700 L570 420 Z" fill="${s.accent}" stroke="#2a1a3e" stroke-opacity="0.15" stroke-width="10" stroke-linejoin="round"/>` +
      `<rect x="215" y="400" width="370" height="40" rx="20" fill="#fff5dc"/>` +
      `<path d="M240 410 Q 240 230 400 230 Q 560 230 560 410 Z" fill="${a}"/>` +
      (s.name.includes("Chip") ? `<g fill="#5b3423"><circle cx="320" cy="320" r="10"/><circle cx="470" cy="300" r="9"/><circle cx="420" cy="370" r="8"/><circle cx="350" cy="380" r="9"/><circle cx="500" cy="370" r="8"/></g>` : "") +
      `<rect x="470" y="180" width="26" height="170" rx="13" fill="#fff" transform="rotate(25 483 265)"/>` +
      face(400, 560);
  } else if (s.kind === "stick") {
    body =
      `<rect x="372" y="560" width="56" height="190" rx="24" fill="#e8b46a"/>` +
      `<rect x="270" y="130" width="260" height="470" rx="130" fill="${a}"/>` +
      `<path d="M270 300 Q 400 260 530 300 L530 260 Q 400 220 270 260 Z" fill="${s.accent}" opacity="0.6"/>` +
      `<circle cx="505" cy="170" r="50" fill="${s.bg}"/>` +
      face(400, 400);
  } else {
    body =
      `<rect x="170" y="300" width="460" height="380" rx="40" fill="#fff5dc"/>` +
      `<rect x="170" y="300" width="153" height="380" rx="0" fill="${a}"/>` +
      `<rect x="323" y="300" width="154" height="380" fill="${b}"/>` +
      `<rect x="477" y="300" width="153" height="380" fill="${c}"/>` +
      `<rect x="170" y="300" width="460" height="380" rx="40" fill="none" stroke="#2a1a3e" stroke-opacity="0.15" stroke-width="12"/>` +
      `<rect x="150" y="230" width="500" height="90" rx="40" fill="${s.accent}"/>` +
      face(400, 470);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  <rect width="800" height="800" fill="${s.bg}"/>
  <circle cx="400" cy="420" r="330" fill="#ffffff" opacity="0.45"/>
  ${sprinkles(i + 1)}
  ${body}
</svg>`;
}

/* ------------------------------------------------------------------ */

async function signInHost(admin: SupabaseClient<Database>) {
  // Find or create the host user (no password; they sign in with a magic link in the app).
  let userId: string | null = null;
  for (let page = 1; page < 50 && !userId; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    userId = data.users.find((u) => u.email?.toLowerCase() === HOST_EMAIL.toLowerCase())?.id ?? null;
    if (data.users.length < 200) break;
  }
  if (!userId) {
    const { data, error } = await admin.auth.admin.createUser({ email: HOST_EMAIL, email_confirm: true });
    if (error) throw error;
    userId = data.user.id;
    console.log(`✓ Created host user ${HOST_EMAIL}`);
  }

  // Get a real session for that user without touching their password.
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: "magiclink", email: HOST_EMAIL });
  if (linkErr) throw linkErr;
  const hostClient = createClient<Database>(URL_, ANON, noSession);
  const { error: otpErr } = await hostClient.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "magiclink" });
  if (otpErr) throw otpErr;
  return { hostClient, userId };
}

async function main() {
  const admin = createClient<Database>(URL_, SERVICE, noSession);
  const { hostClient: host, userId } = await signInHost(admin);
  console.log(`✓ Signed in as host ${HOST_EMAIL}`);

  await host.from("hosts").update({ display_name: "Demo Host" }).eq("id", userId).is("display_name", null);

  // ---------- menu library (idempotent by name) ----------
  const { data: existing, error: exErr } = await host.from("menu_items").select("id, name");
  if (exErr) throw exErr;
  const byName = new Map(existing.map((m) => [m.name, m.id]));

  for (const [i, s] of SAMPLES.entries()) {
    if (byName.has(s.name)) continue;
    const webp = await sharp(Buffer.from(art(s, i))).resize(800, 800).webp({ quality: 82 }).toBuffer();
    const path = `${userId}/seed-${s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webp`;
    const { error: upErr } = await host.storage.from("menu-images").upload(path, webp, { contentType: "image/webp", upsert: true });
    if (upErr) throw upErr;
    const { data, error } = await host.from("menu_items").insert({ name: s.name, price: s.price, tags: s.tags, image_path: path }).select("id").single();
    if (error) throw error;
    byName.set(s.name, data.id);
    console.log(`  + ${s.name}`);
  }
  console.log(`✓ Menu library has ${byName.size} items`);

  // ---------- demo party ----------
  const items = SAMPLES.map((s) => ({
    menu_item_id: byName.get(s.name)!,
    price_override: s.name === "Mango Stick" ? 140 : null, // a "today only" price
  }));
  const { data: party, error: pErr } = await host.rpc("create_party", {
    p_title: "Demo: Friday treat 🍦",
    p_sponsor_name: "Mr. Ranil",
    p_sponsor_budget: 5000,
    p_currency: "LKR",
    p_items: items,
  });
  if (pErr) throw pErr;
  console.log(`✓ Created demo party (PIN ${party.pin})`);

  const { error: openErr } = await host.from("parties").update({ status: "picking" }).eq("id", party.id);
  if (openErr) throw openErr;

  const { data: pis, error: piErr } = await host.from("party_items").select("id, menu_item_id").eq("party_id", party.id);
  if (piErr) throw piErr;
  const itemId = (name: string) => pis.find((p) => p.menu_item_id === byName.get(name))!.id;

  // ---------- participants join + pick via the anon RPCs ----------
  const anon = createClient<Database>(URL_, ANON, noSession);
  type Joined = { party_id: string; person_id: string; session_token: string };
  const join = async (name: string) => {
    const { data, error } = await anon.rpc("join_party", { p_pin: party.pin, p_name: name });
    if (error) throw error;
    return data as unknown as Joined;
  };
  const pick = async (j: Joined, personId: string, item: string, qty: number, note: string | null = null) => {
    const { error } = await anon.rpc("set_order", {
      p_party_id: j.party_id,
      p_token: j.session_token,
      p_person_id: personId,
      p_party_item_id: itemId(item),
      p_qty: qty,
      p_note: note,
    });
    if (error) throw error;
  };

  const nimali = await join("Nimali");
  const kasun = await join("Kasun");
  const dilini = await join("Dilini");
  await join("Tharindu"); // still choosing

  await pick(nimali, nimali.person_id, "Strawberry Cone", 1);
  const { data: proxy, error: proxyErr } = await anon.rpc("add_proxy_person", {
    p_party_id: nimali.party_id,
    p_token: nimali.session_token,
    p_name: "Mr. Samith",
  });
  if (proxyErr) throw proxyErr;
  await pick(nimali, (proxy as { person_id: string }).person_id, "Chocolate Cone", 1, "no nuts if possible");
  await pick(kasun, kasun.person_id, "Choc Bar", 1);
  await pick(dilini, dilini.person_id, "Mint Choc Chip Cup", 1);
  await pick(dilini, dilini.person_id, "Mango Stick", 1); // one treat each: this swaps her pick
  for (const j of [nimali, kasun]) {
    const { error } = await anon.rpc("confirm_picks", { p_party_id: j.party_id, p_token: j.session_token });
    if (error) throw new Error(`confirm_picks: ${error.message}`);
  }
  console.log("✓ 4 people joined: Nimali (+ Mr. Samith) and Kasun confirmed, Dilini picked, Tharindu still choosing");

  console.log(`
🍦 Done!
   Host:        ${SITE}/host  (sign in with a magic link to ${HOST_EMAIL})
   Party:       ${SITE}/host/party/${party.id}
   Join as you: ${SITE}/join/${party.pin}
`);
}

/** `npm run seed -- --preview <dir>` renders the placeholder art to PNGs without touching Supabase. */
async function preview(dir: string) {
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dir, { recursive: true });
  await Promise.all(SAMPLES.map((s, i) => sharp(Buffer.from(art(s, i))).resize(600, 600).webp({ quality: 82 }).toFile(`${dir}/seed-${i}.webp`)));
  const tiles = await Promise.all(SAMPLES.map((s, i) => sharp(Buffer.from(art(s, i))).resize(200, 200).png().toBuffer()));
  await sharp({ create: { width: 800, height: 400, channels: 3, background: "#1d1238" } })
    .composite(tiles.map((input, i) => ({ input, left: (i % 4) * 200, top: Math.floor(i / 4) * 200 })))
    .png()
    .toFile(`${dir}/seed-preview.png`);
  console.log(`Wrote ${dir}/seed-preview.png`);
}

(PREVIEW > 0 ? preview(process.argv[PREVIEW + 1] ?? ".") : main()).catch((e) => {
  console.error("✖ Seed failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
