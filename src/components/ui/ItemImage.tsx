import Image from "next/image";
import { menuImageUrl } from "@/lib/image";
import { cn } from "@/lib/cn";

const FALLBACKS = ["🍦", "🍨", "🍧", "🍫", "🍓", "🥭"];

/** Square-ish photo of an ice cream with a cute emoji fallback. Images are pre-compressed, so no optimizer. */
export function ItemImage({ path, name, className, sizes = "(min-width: 1024px) 25vw, 50vw", priority }: {
  path: string | null;
  name: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const url = menuImageUrl(path);
  const emoji = FALLBACKS[name.length % FALLBACKS.length];
  return (
    <div className={cn("relative overflow-hidden bg-gradient-to-br from-strawberry-300 via-vanilla to-mint-300", className)}>
      {url ? (
        <Image src={url} alt={name} fill sizes={sizes} unoptimized priority={priority} className="object-cover" />
      ) : (
        <div role="img" aria-label={name} className="absolute inset-0 grid place-items-center text-6xl">
          <span aria-hidden>{emoji}</span>
        </div>
      )}
    </div>
  );
}
