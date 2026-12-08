"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { emailSchema } from "@/lib/schemas";
import { safeNext } from "@/lib/safe-next";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Logo } from "@/components/ui/Logo";

export function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const linkFailed = params.get("error") === "link";

  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(linkFailed ? "That sign-in link expired or was already used. Request a new one." : null);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid email");
      return;
    }
    setSending(true);
    setError(null);
    const { error: err } = await supabaseBrowser().auth.signInWithOtp({
      email: parsed.data,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setSending(false);
    if (err) setError(err.message.includes("rate") ? "Too many requests — wait a minute and try again." : err.message);
    else setSentTo(parsed.data);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-6">
      <div className="text-center">
        <Logo size="lg" />
        <p className="mt-3 text-lg text-vanilla/80">Host sign in — no password needed.</p>
      </div>

      {sentTo ? (
        <div className="animate-pop rounded-[var(--radius-card)] bg-vanilla p-6 text-center text-ink shadow-chunky">
          <div aria-hidden className="text-6xl">
            📬
          </div>
          <h1 className="mt-2 text-2xl font-semibold">Check your inbox!</h1>
          <p className="mt-2 text-ink-soft">
            We sent a magic link to <strong className="text-ink">{sentTo}</strong>. Open it on this device to sign in.
          </p>
          <button type="button" className="mt-4 min-h-12 font-bold text-strawberry-600 underline" onClick={() => setSentTo(null)}>
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <h1 className="sr-only">Host sign in</h1>
          <Field
            label="Your work email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
            required
          />
          <Button type="submit" size="lg" loading={sending}>
            Send me a magic link ✨
          </Button>
        </form>
      )}
    </main>
  );
}
