/**
 * Prints a one-time host sign-in link without sending an email.
 * Useful while Supabase's built-in mailer is rate-limited.
 *
 *   npm run host-link                    # uses SEED_HOST_EMAIL
 *   npm run host-link -- you@company.com
 *
 * Needs SUPABASE_SERVICE_ROLE_KEY (secret key) in .env / .env.local,
 * so it only works on your own machine. Open the link in the browser
 * you want to be signed in on. It expires after one use or ~1 hour.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });
config();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = (process.argv[2] ?? process.env.SEED_HOST_EMAIL ?? "").trim();
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

if (!url || !secret) {
  console.error("✖ Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}
if (!email.includes("@")) {
  console.error("✖ Pass an email: npm run host-link -- you@company.com (or set SEED_HOST_EMAIL)");
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

async function main() {
  // Make sure the user exists (and is confirmed) so the link signs straight in.
  let exists = false;
  for (let page = 1; page < 50 && !exists; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    exists = data.users.some((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (data.users.length < 200) break;
  }
  if (!exists) {
    const { error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (error) throw error;
    console.log(`✓ Created host ${email}`);
  }

  // generateLink does NOT send an email (and doesn't count towards the email rate limit).
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;

  const link = `${site}/auth/callback?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=magiclink&next=/host`;
  console.log(`\n🍦 Sign-in link for ${email} (one use, ~1 hour):\n\n${link}\n`);
}

main().catch((e) => {
  console.error("✖", e instanceof Error ? e.message : e);
  process.exit(1);
});
