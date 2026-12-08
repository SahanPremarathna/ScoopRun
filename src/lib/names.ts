/** Deterministic pastel bubble colour per name (with a matching readable text colour). */
const BUBBLES = [
  "bg-strawberry text-ink",
  "bg-mint text-ink",
  "bg-vanilla text-ink",
  "bg-blueberry text-ink",
  "bg-mango text-ink",
  "bg-strawberry-300 text-ink",
  "bg-mint-300 text-ink",
  "bg-vanilla-300 text-ink",
] as const;

export function bubbleClass(name: string): string {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return BUBBLES[h % BUBBLES.length]!;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}
