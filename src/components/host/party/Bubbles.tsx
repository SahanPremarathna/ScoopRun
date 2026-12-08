import { bubbleClass } from "@/lib/names";
import { cn } from "@/lib/cn";

/** Colourful name bubbles that float in as people join. */
export function Bubbles({ names, size = "lg" }: { names: { key: string; name: string; sub?: string }[]; size?: "lg" | "md" }) {
  return (
    <ul className="flex flex-wrap justify-center gap-3" aria-label="People in the party">
      {names.map((n, i) => (
        <li
          key={n.key}
          className={cn(
            "animate-float-in rounded-full font-display font-semibold shadow-chunky",
            size === "lg" ? "px-5 py-2.5 text-xl sm:text-2xl" : "px-4 py-2 text-lg",
            bubbleClass(n.name),
          )}
          style={{ animationDelay: `${(i % 6) * 40}ms` }}
        >
          {n.name}
          {n.sub ? <span className="ml-1.5 text-sm font-bold opacity-70">{n.sub}</span> : null}
        </li>
      ))}
    </ul>
  );
}
