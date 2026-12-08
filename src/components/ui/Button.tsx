import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "mint" | "vanilla" | "ghost" | "danger" | "outline";
type Size = "md" | "lg" | "xl";

const base =
  "relative inline-flex select-none items-center justify-center gap-2 rounded-[var(--radius-chunky)] font-display font-semibold " +
  "transition-[transform,box-shadow,background-color,opacity] duration-150 ease-out " +
  "disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 " +
  "enabled:active:translate-y-[4px] enabled:active:shadow-press";

const variants: Record<Variant, string> = {
  primary: "bg-strawberry text-ink shadow-chunky enabled:hover:bg-strawberry-300",
  mint: "bg-mint text-ink shadow-chunky enabled:hover:bg-mint-300",
  vanilla: "bg-vanilla text-ink shadow-chunky enabled:hover:bg-vanilla-200",
  danger: "bg-cherry text-white shadow-chunky enabled:hover:brightness-110",
  ghost: "bg-white/0 text-vanilla enabled:hover:bg-white/10 active:!translate-y-0",
  outline: "border-2 border-vanilla/40 text-vanilla enabled:hover:border-vanilla enabled:hover:bg-white/5 active:!translate-y-0",
};

const sizes: Record<Size, string> = {
  md: "min-h-12 px-5 text-base",
  lg: "min-h-14 px-6 text-lg",
  xl: "min-h-16 px-8 text-xl sm:text-2xl",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn(base, variants[variant], sizes[size], extra);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({ variant = "primary", size = "md", loading, icon, className, children, disabled, type, ...rest }: ButtonProps) {
  return (
    <button
      type={type ?? "button"}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant = "primary", size = "md", className, ...rest }: ButtonLinkProps) {
  return <Link className={buttonClass(variant, size, cn("active:translate-y-[4px] active:shadow-press", className))} {...rest} />;
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-5 animate-spin rounded-full border-[3px] border-current border-r-transparent", className)}
    />
  );
}
