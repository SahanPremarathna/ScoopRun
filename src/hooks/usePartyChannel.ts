"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/browser";

export type ConnectionState = "connecting" | "live" | "reconnecting";

/**
 * Subscribes to the payload-free `changed` broadcast for a party and calls
 * `refetch` (debounced) whenever anything in the party changes.
 *
 * Graceful reconnect: every (re)subscription, tab-focus and network "online"
 * event also triggers a refetch, so nothing missed while offline is lost.
 */
export function usePartyChannel(partyId: string | null, refetch: () => void | Promise<void>): ConnectionState {
  const [state, setState] = useState<ConnectionState>("connecting");
  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  useEffect(() => {
    if (!partyId) return;
    const supabase = supabaseBrowser();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    const schedule = (delay = 120) => {
      clearTimeout(timer);
      timer = setTimeout(() => void refetchRef.current(), delay);
    };

    let channel: RealtimeChannel | null = null;

    const subscribe = () => {
      const ch = supabase.channel(`party:${partyId}`);
      channel = ch;
      ch.on("broadcast", { event: "changed" }, () => schedule())
        .subscribe((status) => {
          // Ignore callbacks from channels we've already replaced/removed.
          if (disposed || channel !== ch) return;
          if (status === "SUBSCRIBED") {
            setState("live");
            schedule(0); // catch up on anything missed while disconnected
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            setState("reconnecting");
            // supabase-js retries joins itself; as a belt-and-braces, rebuild the channel.
            clearTimeout(retry);
            retry = setTimeout(() => {
              if (disposed) return;
              const old = channel;
              channel = null;
              void (old ? supabase.removeChannel(old) : Promise.resolve()).then(() => {
                if (!disposed) subscribe();
              });
            }, 3000);
          }
        });
    };
    subscribe();

    const onWake = () => {
      if (document.visibilityState === "visible") schedule(0);
    };
    const onOnline = () => schedule(0);
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onOnline);

    return () => {
      disposed = true;
      clearTimeout(timer);
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("online", onOnline);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [partyId]);

  return partyId ? state : "connecting";
}
