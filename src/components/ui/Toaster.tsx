"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";

type Toast = { id: number; message: string; tone: "info" | "error" | "success" };

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Fire-and-forget toast from anywhere in client code. */
export function toast(message: string, tone: Toast["tone"] = "info") {
  const id = nextId++;
  toasts = [...toasts.filter((t) => t.message !== message), { id, message, tone }].slice(-3);
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, tone === "error" ? 5000 : 3000);
}

const EMPTY: Toast[] = [];

export function Toaster() {
  const list = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => toasts,
    () => EMPTY,
  );
  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-3"
    >
      {list.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto max-w-md animate-pop rounded-2xl px-4 py-3 font-bold shadow-soft",
            t.tone === "error" && "bg-cherry text-white",
            t.tone === "success" && "bg-mint text-ink",
            t.tone === "info" && "bg-vanilla text-ink",
          )}
        >
          <span aria-hidden className="mr-1">
            {t.tone === "error" ? "😬" : t.tone === "success" ? "🎉" : "🍦"}
          </span>
          {t.message}
        </div>
      ))}
    </div>
  );
}
