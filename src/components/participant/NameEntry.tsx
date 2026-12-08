"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { joinParty, peekParty, toAppError } from "@/lib/rpc";
import { personNameSchema, pinSchema } from "@/lib/schemas";
import { findSessionByPin, saveSession, type ParticipantSession } from "@/lib/session";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Logo } from "@/components/ui/Logo";
import { Skeleton } from "@/components/ui/Skeleton";

type Peek = Awaited<ReturnType<typeof peekParty>>;
type Dup = { name: string; isProxy: boolean; pickedBy: string | null };

export function NameEntry() {
  const router = useRouter();
  const { pin: rawPin } = useParams<{ pin: string }>();
  const pinOk = pinSchema.safeParse(rawPin);
  const pin = pinOk.success ? pinOk.data : null;

  const [party, setParty] = useState<Peek | undefined>(undefined);
  const [existing, setExisting] = useState<ParticipantSession | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<Dup | null>(null);
  const [joining, setJoining] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!pin) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage read on mount
    setExisting(findSessionByPin(pin));
    peekParty(pin)
      .then(setParty)
      .catch((e) => {
        setParty(null);
        setError(toAppError(e).message);
      });
  }, [pin]);

  async function join(allowDuplicate: boolean, e?: FormEvent) {
    e?.preventDefault();
    if (!pin) return;
    const parsed = personNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please enter your name");
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const res = await joinParty(pin, parsed.data, allowDuplicate);
      if (res.status === "duplicate_name") {
        setDup({ name: res.name, isProxy: res.is_proxy, pickedBy: res.picked_by });
        setJoining(false);
        return;
      }
      saveSession({
        partyId: res.party_id,
        pin,
        participantId: res.participant_id,
        personId: res.person_id,
        token: res.session_token,
        name: parsed.data,
      });
      router.replace(`/play/${res.party_id}`);
    } catch (err) {
      setError(toAppError(err).message);
      setJoining(false);
    }
  }

  function addInitial() {
    setDup(null);
    setName((n) => `${n.trim()} `);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }

  if (!pin || party === null) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
        <div aria-hidden className="text-7xl">
          🫠
        </div>
        <h1 className="text-3xl font-bold">Hmm, no party with PIN {rawPin}</h1>
        <p className="text-vanilla/80">{error ?? "It might be over already, or there's a typo. Check with your host."}</p>
        <ButtonLink href="/" size="lg">
          Try another PIN
        </ButtonLink>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-6 py-10">
      <div className="text-center">
        <Logo href="/" />
        {party === undefined ? (
          <div className="mt-4 flex flex-col items-center gap-2">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-5 w-40" />
          </div>
        ) : (
          <>
            <h1 className="mt-4 text-3xl font-bold">{party.title || "Scoop Party"} 🍦</h1>
            <p className="mt-1 text-lg text-vanilla/80">
              Treat by <strong className="text-mint">{party.sponsor_name}</strong>
            </p>
          </>
        )}
      </div>

      {existing ? (
        <div className="animate-pop rounded-[var(--radius-card)] bg-night-2 p-5 text-center ring-1 ring-white/10">
          <p className="text-lg">
            Welcome back, <strong>{existing.name}</strong>! 👋
          </p>
          <ButtonLink href={`/play/${existing.partyId}`} size="lg" variant="mint" className="mt-3 w-full">
            Continue as {existing.name}
          </ButtonLink>
          <button type="button" className="mt-2 min-h-12 font-bold text-vanilla/70 underline" onClick={() => setExisting(null)}>
            I&apos;m someone else
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void join(false, e)} className="flex flex-col gap-4" noValidate>
          <div className="rounded-2xl bg-mango/15 p-4 text-center text-lg font-bold text-mango ring-2 ring-mango/40">
            Please use your REAL name 🙂 – this is how we&apos;ll hand out the ice creams!
          </div>
          <Field
            ref={inputRef}
            label="Your name"
            labelClassName="text-xl"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setDup(null);
              setError(null);
            }}
            placeholder="Your first and last name"
            autoComplete="name"
            autoCapitalize="words"
            maxLength={40}
            error={error}
            autoFocus
            className="min-h-16 text-2xl"
          />

          {dup ? (
            <div role="alert" className="animate-pop rounded-[var(--radius-card)] bg-vanilla p-4 text-ink shadow-chunky">
              <p className="text-lg font-bold">
                {dup.isProxy && dup.pickedBy
                  ? `${dup.pickedBy} is already picking for a “${dup.name}”.`
                  : `Someone named ${dup.name} is already here – add an initial?`}
              </p>
              {dup.isProxy ? (
                <p className="mt-1 text-ink-soft">If that&apos;s you, you&apos;re covered! Otherwise add an initial so we can tell you apart.</p>
              ) : null}
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Button onClick={addInitial} className="flex-1">
                  Add an initial
                </Button>
                <Button variant="ghost" className="flex-1 !text-ink hover:!bg-ink/10" onClick={() => void join(true)} loading={joining}>
                  Join as “{name.trim()}” anyway
                </Button>
              </div>
            </div>
          ) : (
            <Button type="submit" size="xl" loading={joining} disabled={!name.trim()}>
              Let&apos;s go! 🍨
            </Button>
          )}
        </form>
      )}

      <p className="text-center text-sm text-vanilla/60">
        Wrong party?{" "}
        <Link href="/" className="inline-block min-h-12 py-3 font-bold underline">
          Enter a different PIN
        </Link>
      </p>
    </main>
  );
}
