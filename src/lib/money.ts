const formatters = new Map<string, Intl.NumberFormat>();

/** "LKR 1,250" (drops .00, keeps real cents). */
export function formatMoney(amount: number, currency: string): string {
  const cents = Math.round(amount * 100) % 100 !== 0;
  const key = `${currency}:${cents}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat("en-LK", {
        style: "currency",
        currency,
        currencyDisplay: "code",
        minimumFractionDigits: cents ? 2 : 0,
        maximumFractionDigits: 2,
      });
    } catch {
      f = new Intl.NumberFormat("en-LK", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 });
    }
    formatters.set(key, f);
  }
  // Normalise the non-breaking space some locales emit, so tests & copy stay predictable.
  return f.format(amount).replace(/\u00a0/g, " ");
}

/** Sum with cent-precision to avoid float drift (0.1 + 0.2). */
export function sumMoney(values: number[]): number {
  return values.reduce((acc, v) => acc + Math.round(v * 100), 0) / 100;
}
