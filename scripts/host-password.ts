/**
 * Sets (or resets) a host's password — no email involved. Creates the host if needed.
 *
 *   npm run host-password -- you@company.com "a-new-password"
 *
 * Use it for accounts created before password sign-in existed (e.g. by the seed
 * script or a magic link), or when a host forgets their password.
 * Needs SUPABASE_SERVICE_ROLE_KEY (secret key), so it only works on your machine.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });
config();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
const [emailArg, password] = process.argv.slice(2);
const email = (emailArg ?? "").trim();

if (!url || !secret) {
  console.error("✖ Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}
if (!email.includes("@") || !password || password.length < 8) {
  console.error('✖ Usage: npm run host-password -- you@company.com "at-least-8-chars"');
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

async function main() {
  let userId: string | null = null;
  for (let page = 1; page < 50 && !userId; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    userId = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id ?? null;
    if (data.users.length < 200) break;
  }
  if (userId) {
    const { error } = await admin.auth.admin.updateUserById(userId, { password, email_confirm: true });
    if (error) throw error;
    console.log(`✓ Password updated for ${email}. Sign in at /auth/login.`);
  } else {
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    console.log(`✓ Created host ${email} with that password. Sign in at /auth/login.`);
  }
}

main().catch((e) => {
  console.error("✖", e instanceof Error ? e.message : e);
  process.exit(1);
});
