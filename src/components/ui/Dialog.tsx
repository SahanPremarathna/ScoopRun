"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  /** "center" = dialog, "sheet" = bottom sheet on phones (centered panel on wide screens). */
  variant?: "center" | "sheet";
  className?: string;
};

/**
 * Accessible modal built on the native <dialog> element:
 * focus trapping, Esc-to-close and inert background come for free.
 */
export function Modal({ open, onClose, title, children, variant = "center", className }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // backdrop click
      }}
      className={cn(
        "m-0 max-h-none max-w-none bg-transparent p-0 text-ink backdrop:bg-night/70 backdrop:backdrop-blur-sm open:animate-fade-in",
        variant === "sheet"
          ? "fixed inset-x-0 bottom-0 top-auto w-full sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg"
          : "fixed inset-0 m-auto h-fit w-[min(92vw,28rem)]",
      )}
    >
      <div
        className={cn(
          "flex max-h-[85dvh] flex-col bg-vanilla shadow-soft",
          variant === "sheet"
            ? "animate-sheet-up rounded-t-[28px] sm:rounded-[28px] sm:animate-pop"
            : "animate-pop rounded-[28px]",
          className,
        )}
      >
        {variant === "sheet" ? <div aria-hidden className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-ink/20 sm:hidden" /> : null}
        <div className="flex items-start justify-between gap-3 px-5 pt-4 sm:px-6 sm:pt-6">
          <h2 id={titleId} className="text-2xl font-semibold text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 -mt-1 grid size-12 shrink-0 place-items-center rounded-full text-2xl text-ink-soft hover:bg-ink/10"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-safe pt-2 sm:px-6 sm:pb-6">{children}</div>
      </div>
    </dialog>
  );
}

type ConfirmProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  children?: ReactNode;
  confirmLabel: ReactNode;
  cancelLabel?: string;
  tone?: "primary" | "danger" | "mint";
  loading?: boolean;
};

export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel, cancelLabel = "Not yet", tone = "primary", loading }: ConfirmProps) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {children ? <div className="text-lg text-ink-soft">{children}</div> : null}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" className="!text-ink hover:!bg-ink/10" onClick={onClose}>
          {cancelLabel}
        </Button>
        <Button variant={tone} size="lg" onClick={onConfirm} loading={loading} autoFocus>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
