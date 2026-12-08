/** Beginner-friendly number formatting. */

export function pct(rate: number, digits = 1): string {
  return `${(rate * 100).toFixed(digits)}%`;
}

export function usd(amount: number, digits = 0): string {
  // A true minus sign (U+2212), and no "−$0" for tiny negatives that round to zero.
  const sign = amount < 0 && Math.abs(amount) >= 0.5 * 10 ** -digits ? "\u2212" : "";
  return `${sign}$${Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

/** Token amount without a currency: "430", "2,100", "4.5". */
export function tokenAmount(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: Math.abs(n) >= 10 ? 0 : 1 });
}

export function listJoin(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
