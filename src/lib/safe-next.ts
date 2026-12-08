/** Only allow same-origin relative redirects (blocks //evil.com and absolute URLs). */
export function safeNext(next: string | null | undefined, fallback = "/host"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
