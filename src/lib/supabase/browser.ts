"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { publicEnv } from "@/lib/env";

export type DB = SupabaseClient<Database>;

let client: DB | undefined;

/** Singleton browser client (shares one Realtime socket across the app). */
export function supabaseBrowser(): DB {
  client ??= createBrowserClient<Database>(publicEnv().supabaseUrl, publicEnv().supabaseAnonKey);
  return client;
}
