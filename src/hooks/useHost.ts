"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { Tables } from "@/types/database";

export type HostInfo = { id: string; email: string | null; profile: Tables<"hosts"> | null };

/** The signed-in host (the proxy already guarantees a session on /host/*). */
export function useHost(): HostInfo | null {
  const [host, setHost] = useState<HostInfo | null>(null);
  useEffect(() => {
    let alive = true;
    const supabase = supabaseBrowser();
    void (async () => {
      const { data } = await supabase.auth.getUser();
      if (!alive || !data.user) return;
      const { data: profile } = await supabase.from("hosts").select("*").eq("id", data.user.id).maybeSingle();
      if (alive) setHost({ id: data.user.id, email: data.user.email ?? null, profile: profile ?? null });
    })();
    return () => {
      alive = false;
    };
  }, []);
  return host;
}
