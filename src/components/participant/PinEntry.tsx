"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { peekParty, toAppError } from "@/lib/rpc";
import { pinSchema } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";

export function PinEntry() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const parsed = pinSchema.safeParse(pin);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter the 6-digit PIN");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const party = await peekParty(parsed.data);
      if (!party) {
        setError("No party with that PIN 🤔 Double-check with your host.");
        setChecking(false);
        return;
      }
      router.push(`/join/${parsed.data}`);
    } catch (err) {
      setError(toAppError(err).message);
      setChecking(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-10 px-6 py-10">
      <div className="text-center">
        <Logo size="lg" href={null} />
        <p className="mt-4 text-lg text-vanilla/80">Someone&apos;s doing an ice cream run. Hop in! 🏃‍♀️</p>
      </div>

      <form onSubmit={submit} className="flex w-full flex-col gap-4" noValidate>
        <label htmlFor="pin" className="text-center font-display text-2xl font-semibold">
          Game PIN
        </label>
        <input
          id="pin"
          value={pin}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setPin(v);
            setError(null);
          }}
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]*"
          maxLength={7}
          placeholder="123456"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "pin-err" : undefined}
          className="min-h-20 w-full rounded-[24px] border-4 border-transparent bg-vanilla text-center font-display text-5xl font-bold tracking-[0.3em] text-ink shadow-chunky outline-none placeholder:text-ink/20 focus:border-strawberry-600 aria-invalid:border-cherry"
        />
        {error ? (
          <p id="pin-err" role="alert" className="text-center font-bold text-strawberry-300">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="xl" loading={checking} disabled={pin.length !== 6}>
          Enter 🍦
        </Button>
      </form>

      <p className="text-vanilla/70">
        Doing the run?{" "}
        <Link href="/host" className="inline-block min-h-12 py-3 font-bold text-mint underline underline-offset-4">
          Host a party
        </Link>
      </p>
    </main>
  );
}
