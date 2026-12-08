"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { AuthError } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { emailSchema, passwordSchema } from "@/lib/schemas";
import { safeNext } from "@/lib/safe-next";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Logo } from "@/components/ui/Logo";

type Mode = "signin" | "signup";

function friendly(err: AuthError, mode: Mode): { message: string; switchTo?: Mode } {
  const code = err.code ?? "";
  if (code === "invalid_credentials" || /invalid login credentials/i.test(err.message))
    return { message: "Wrong email or password. New here?", switchTo: "signup" };
  if (code === "user_already_exists" || /already registered/i.test(err.message))
    return { message: "That email already has an account.", switchTo: "signin" };
  if (code === "email_not_confirmed")
    return { message: "This account isn't confirmed yet. Ask the admin to turn off “Confirm email” in Supabase (Auth → Providers → Email)." };
  if (code === "weak_password") return { message: err.message || "That password is too weak — try a longer one." };
  if (code === "signup_disabled") return { message: "New host accounts are switched off. Ask the admin to create one for you." };
  if (err.status === 429) return { message: "Too many attempts — please wait a moment and try again." };
  return { message: err.message || (mode === "signin" ? "Couldn't sign in." : "Couldn't create the account.") };
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const linkFailed = params.get("error") === "link";

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>(
    linkFailed ? { form: "That sign-in link expired or was already used." } : {},
  );
  const [switchHint, setSwitchHint] = useState<Mode | null>(null);
  const [busy, setBusy] = useState(false);

  function changeMode(m: Mode) {
    setMode(m);
    setErrors({});
    setSwitchHint(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const em = emailSchema.safeParse(email.trim());
    const pw = mode === "signup" ? passwordSchema.safeParse(password) : { success: password.length > 0, error: null };
    const nextErrors: typeof errors = {};
    if (!em.success) nextErrors.email = em.error.issues[0]?.message ?? "Invalid email";
    if (!pw.success) nextErrors.password = pw.error?.issues[0]?.message ?? "Enter your password";
    setErrors(nextErrors);
    setSwitchHint(null);
    if (!em.success || !pw.success) return;

    setBusy(true);
    const supabase = supabaseBrowser();
    const { data, error } =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email: em.data, password })
        : await supabase.auth.signUp({ email: em.data, password });

    if (error) {
      const f = friendly(error, mode);
      setErrors({ form: f.message });
      setSwitchHint(f.switchTo ?? null);
      setBusy(false);
      return;
    }
    if (!data.session) {
      // Sign-up succeeded but Supabase still requires email confirmation.
      setErrors({
        form: "Account created, but Supabase is set to require email confirmation. Turn off “Confirm email” (Auth → Providers → Email), then sign in.",
      });
      setMode("signin");
      setBusy(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-6">
      <div className="text-center">
        <Logo size="lg" />
        <p className="mt-3 text-lg text-vanilla/80">Host sign in</p>
      </div>

      <div className="grid grid-cols-2 gap-1.5 rounded-full bg-night-3 p-1.5" role="tablist" aria-label="Sign in or create account">
        {(
          [
            ["signin", "Sign in"],
            ["signup", "Create account"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => changeMode(m)}
            className={cn(
              "min-h-12 rounded-full font-display font-semibold transition-colors",
              mode === m ? "bg-vanilla text-ink shadow-chunky" : "text-vanilla/80 hover:bg-white/5",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <h1 className="sr-only">{mode === "signin" ? "Host sign in" : "Create a host account"}</h1>
        <Field
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <Field
          label="Password"
          type={showPw ? "text" : "password"}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint={mode === "signup" ? "At least 8 characters. No email is sent — you're in straight away." : undefined}
          required
          trailing={
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="min-h-10 rounded-lg px-2 text-sm font-bold text-ink-soft hover:text-ink"
              aria-pressed={showPw}
              aria-label={showPw ? "Hide password" : "Show password"}
            >
              {showPw ? "Hide" : "Show"}
            </button>
          }
        />

        {errors.form ? (
          <div role="alert" className="rounded-2xl bg-strawberry/15 p-4 font-bold text-strawberry-300 ring-2 ring-strawberry/40">
            ⚠️ {errors.form}
            {switchHint ? (
              <button type="button" onClick={() => changeMode(switchHint)} className="ml-1 min-h-8 text-mint underline">
                {switchHint === "signup" ? "Create an account" : "Sign in"}
              </button>
            ) : null}
          </div>
        ) : null}

        <Button type="submit" size="lg" loading={busy}>
          {mode === "signin" ? "Sign in 🍦" : "Create account 🎉"}
        </Button>
      </form>
    </main>
  );
}
