"use client";

import { useState, type FormEvent } from "react";
import { noteSchema, personNameSchema, type ProxyResult } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";

/* ------------------------------------------------------------------ */
/* "Pick for someone else" → add a proxy person                         */
/* ------------------------------------------------------------------ */
export function AddPersonDialog({
  open,
  onClose,
  onAdd,
  myName,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string, allowDuplicate: boolean) => Promise<ProxyResult | null>;
  myName: string;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<Extract<ProxyResult, { status: "duplicate_name" }> | null>(null);
  const [busy, setBusy] = useState(false);

  function close() {
    setName("");
    setError(null);
    setDup(null);
    onClose();
  }

  async function submit(allowDuplicate: boolean, e?: FormEvent) {
    e?.preventDefault();
    const parsed = personNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a name");
      return;
    }
    setBusy(true);
    const res = await onAdd(parsed.data, allowDuplicate);
    setBusy(false);
    if (!res) return;
    if (res.status === "duplicate_name") {
      setDup(res);
      return;
    }
    close();
  }

  return (
    <Modal open={open} onClose={close} title="Pick for someone else ➕" variant="sheet">
      <form onSubmit={(e) => void submit(false, e)} className="flex flex-col gap-4 pb-2 [&_label]:text-ink" noValidate>
        <p className="text-ink-soft">
          Who are you picking for? Use their real name so the host knows who gets it. It&apos;ll show as{" "}
          <strong className="text-ink">&ldquo;picked by {myName}&rdquo;</strong>.
        </p>
        <Field
          label="Their name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
            setDup(null);
          }}
          placeholder="e.g. My manager"
          autoComplete="off"
          autoCapitalize="words"
          maxLength={40}
          error={error}
          autoFocus
          className="!bg-white ring-2 ring-ink/10"
        />
        {dup ? (
          <div role="alert" className="rounded-2xl bg-mango/30 p-4 text-ink">
            <p className="font-bold">
              {dup.picked_by && dup.is_proxy
                ? `${dup.picked_by} is already picking for “${dup.name}”.`
                : `“${dup.name}” is already in this party.`}
            </p>
            <p className="mt-1 text-sm text-ink-soft">Picking for the same person twice means they get two orders. Different person? Add an initial.</p>
            <Button className="mt-3 w-full" variant="vanilla" onClick={() => void submit(true)} loading={busy}>
              It&apos;s a different person — add anyway
            </Button>
          </div>
        ) : (
          <Button type="submit" size="lg" loading={busy} disabled={!name.trim()}>
            Start picking for them
          </Button>
        )}
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Note for a pick                                                     */
/* ------------------------------------------------------------------ */
export function NoteDialog({
  open,
  onClose,
  itemName,
  forName,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  itemName: string;
  forName: string;
  initial: string | null;
  onSave: (note: string | null) => void;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = noteSchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Too long");
      return;
    }
    onSave(parsed.data || null);
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={`Note for ${itemName}`} variant="sheet">
      <form onSubmit={submit} className="flex flex-col gap-3 pb-2" noValidate>
        <label htmlFor="pick-note" className="text-ink-soft">
          For {forName}. Short and sweet, e.g. &ldquo;no nuts if possible&rdquo;.
        </label>
        <textarea
          id="pick-note"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          maxLength={140}
          rows={3}
          autoFocus
          aria-invalid={error ? true : undefined}
          aria-describedby="pick-note-count"
          className="w-full rounded-2xl border-2 border-ink/15 bg-white p-3 text-lg text-ink outline-none focus:border-strawberry-600"
        />
        <p id="pick-note-count" className="text-right text-sm text-ink-soft">
          {value.length}/140
        </p>
        {error ? (
          <p role="alert" className="font-bold text-cherry">
            {error}
          </p>
        ) : null}
        <div className="flex gap-2">
          {initial ? (
            <Button
              variant="ghost"
              className="!text-ink hover:!bg-ink/10"
              onClick={() => {
                onSave(null);
                onClose();
              }}
            >
              Remove note
            </Button>
          ) : null}
          <Button type="submit" size="lg" className="flex-1">
            Save note
          </Button>
        </div>
      </form>
    </Modal>
  );
}
