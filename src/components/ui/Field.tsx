"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export const inputClass =
  "w-full min-h-12 rounded-2xl border-2 border-transparent bg-vanilla px-4 text-lg text-ink placeholder:text-ink-soft/70 " +
  "shadow-[inset_0_2px_0_rgb(0_0_0/0.06)] outline-none transition-colors focus:border-strawberry-600 " +
  "aria-invalid:border-cherry";

type FieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  labelClassName?: string;
  trailing?: ReactNode;
};

/** Labelled text input with hint + error wired up for screen readers. */
export function Field({ label, hint, error, className, labelClassName, trailing, ...rest }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={cn("font-display text-base font-medium text-vanilla", labelClassName)}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={cn(inputClass, trailing ? "pr-16" : undefined, className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={cn(hint ? hintId : undefined, error ? errId : undefined) || undefined}
          {...rest}
        />
        {trailing ? <div className="absolute inset-y-0 right-3 flex items-center">{trailing}</div> : null}
      </div>
      {hint ? (
        <p id={hintId} className="text-sm text-vanilla/75">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errId} role="alert" className="flex items-center gap-1 text-sm font-bold text-strawberry-300">
          <span aria-hidden>⚠️</span> {error}
        </p>
      ) : null}
    </div>
  );
}
