"use client";

import { QRCodeSVG } from "qrcode.react";
import { siteOrigin } from "@/lib/env";
import { cn } from "@/lib/cn";
import { toast } from "@/components/ui/Toaster";

export function formatPin(pin: string) {
  return `${pin.slice(0, 3)} ${pin.slice(3)}`;
}

export function joinUrl(pin: string) {
  return `${siteOrigin()}/join/${pin}`;
}

/** Big PIN + QR + share link. `size="hero"` is for the lobby / projector. */
export function JoinPanel({ pin, size = "hero" }: { pin: string; size?: "hero" | "compact" }) {
  const url = joinUrl(pin);
  const host = url.replace(/^https?:\/\//, "").replace(/\/join\/\d+$/, "");

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join the Scoop Party 🍦", text: `PIN ${pin}`, url });
        return;
      } catch {
        /* cancelled → fall through to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied!", "success");
    } catch {
      toast(url);
    }
  }

  const hero = size === "hero";
  return (
    <div className={cn("flex flex-col items-center gap-5 text-center", hero ? "lg:flex-row lg:items-center lg:gap-10 lg:text-left" : "")}>
      <div>
        <p className={cn("font-display text-vanilla/80", hero ? "text-xl sm:text-2xl" : "text-lg")}>
          Go to <strong className="text-vanilla">{host}</strong> and enter
        </p>
        <p className="sr-only">Party PIN: {pin.split("").join(" ")}</p>
        <div
          aria-hidden
          className={cn(
            "mt-2 inline-block rounded-[28px] bg-vanilla px-6 py-3 font-display font-bold tabular-nums tracking-[0.12em] text-ink shadow-chunky",
            hero ? "text-[clamp(3rem,10vw,7.5rem)] leading-none" : "text-5xl",
          )}
        >
          {formatPin(pin)}
        </div>
        <div className="mt-4 flex justify-center lg:justify-start">
          <button
            type="button"
            onClick={share}
            className="min-h-12 rounded-2xl px-4 font-bold text-mint underline decoration-2 underline-offset-4 hover:bg-white/5"
          >
            🔗 Share invite link
          </button>
        </div>
      </div>
      <div className="rounded-[24px] bg-vanilla p-3 shadow-chunky">
        <QRCodeSVG
          value={url}
          size={hero ? 220 : 168}
          bgColor="#fff5dc"
          fgColor="#2a1a3e"
          level="M"
          title={`QR code to join the party with PIN ${pin}`}
          className="h-auto max-w-full"
        />
        <p className="mt-1 text-sm font-bold text-ink-soft">Scan to join 📱</p>
      </div>
    </div>
  );
}
