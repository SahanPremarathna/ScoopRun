"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { compressImage, menuImageUrl, MENU_BUCKET } from "@/lib/image";
import { menuItemSchema, parseMoneyInput, SUGGESTED_TAGS } from "@/lib/schemas";
import { cn } from "@/lib/cn";
import type { Tables } from "@/types/database";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toaster";

type Props = {
  hostId: string;
  currency: string;
  item: Tables<"menu_items"> | null; // null = new
  onSaved: () => void;
};

export function MenuItemForm({ hostId, currency, item, onSaved }: Props) {
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item ? String(item.price) : "");
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [customTag, setCustomTag] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(menuImageUrl(item?.image_path));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const objectUrl = useRef<string | null>(null);
  useEffect(() => () => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  function pickFile(f: File | null) {
    setFile(f);
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = f ? URL.createObjectURL(f) : null;
    setPreview(objectUrl.current ?? menuImageUrl(item?.image_path));
  }

  const toggleTag = (t: string) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  function addCustomTag() {
    const t = customTag.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setCustomTag("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = menuItemSchema.safeParse({ name, price: parseMoneyInput(price) ?? NaN, tags });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] ??= issue.message;
      if (errs.price?.includes("expected number") || Number.isNaN(parseMoneyInput(price))) errs.price = "Enter a price, e.g. 250";
      setErrors(errs);
      return;
    }
    setErrors({});
    setSaving(true);
    const supabase = supabaseBrowser();
    try {
      let imagePath = item?.image_path ?? null;
      if (file) {
        const img = await compressImage(file);
        const path = `${hostId}/${crypto.randomUUID()}.${img.ext}`;
        const { error } = await supabase.storage
          .from(MENU_BUCKET)
          .upload(path, img.blob, { contentType: img.blob.type, cacheControl: "31536000", upsert: false });
        if (error) throw error;
        imagePath = path;
      }
      const row = { name: parsed.data.name, price: parsed.data.price, tags: parsed.data.tags, image_path: imagePath };
      const { error } = item
        ? await supabase.from("menu_items").update(row).eq("id", item.id)
        : await supabase.from("menu_items").insert(row);
      if (error) throw error;
      // Remove the replaced photo (best effort; past parties keep working since they show the current one).
      if (file && item?.image_path && item.image_path !== imagePath) {
        await supabase.storage.from(MENU_BUCKET).remove([item.image_path]);
      }
      toast(item ? "Saved!" : `${parsed.data.name} added to your menu`, "success");
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save — try again", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 pb-2 [&_label]:text-ink" noValidate>
      <div>
        <span className="font-display text-base font-medium text-ink">Photo</span>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="group relative mt-1.5 grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-[var(--radius-card)] border-2 border-dashed border-ink/25 bg-white/60 hover:border-strawberry-600"
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
            <img src={preview} alt="" className="absolute inset-0 size-full object-cover" />
          ) : null}
          <span
            className={cn(
              "relative rounded-2xl px-4 py-2 font-display font-semibold",
              preview ? "bg-ink/75 text-vanilla opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" : "text-ink-soft",
            )}
          >
            {preview ? "📷 Change photo" : "📷 Add a photo"}
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Ice cream photo"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />
        <p className="mt-1 text-sm text-ink-soft">We shrink it to WebP automatically, so any phone photo is fine.</p>
      </div>

      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Chocolate cone" maxLength={60} error={errors.name} autoComplete="off" />
      <Field
        label={`Price (${currency})`}
        inputMode="decimal"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        placeholder="250"
        error={errors.price}
        autoComplete="off"
      />

      <fieldset>
        <legend className="font-display text-base font-medium text-ink">Tags (optional)</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...new Set([...SUGGESTED_TAGS, ...tags])].map((t) => {
            const on = tags.includes(t);
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => toggleTag(t)}
                className={cn(
                  "min-h-11 rounded-full border-2 px-4 font-bold capitalize transition-colors",
                  on ? "border-ink bg-ink text-vanilla" : "border-ink/20 text-ink hover:border-ink/50",
                )}
              >
                {on ? "✓ " : ""}
                {t}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            value={customTag}
            onChange={(e) => setCustomTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomTag();
              }
            }}
            maxLength={24}
            placeholder="Custom tag…"
            aria-label="Custom tag"
            className="min-h-11 flex-1 rounded-2xl border-2 border-ink/15 bg-white px-3 text-ink outline-none focus:border-strawberry-600"
          />
          <Button variant="vanilla" onClick={addCustomTag} disabled={!customTag.trim()} className="!min-h-11 !shadow-none ring-2 ring-ink/15">
            Add
          </Button>
        </div>
        {errors.tags ? <p className="mt-1 text-sm font-bold text-cherry">{errors.tags}</p> : null}
      </fieldset>

      <Button type="submit" size="lg" loading={saving}>
        {item ? "Save changes" : "Add to menu 🍦"}
      </Button>
    </form>
  );
}
