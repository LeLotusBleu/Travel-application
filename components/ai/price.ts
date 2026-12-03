import type { Spot } from "@/lib/ai/schemas";

export type Fx = { from: string; to: string; rate: number } | null;

const ZERO_DECIMAL = new Set(["JPY", "KRW", "VND", "IDR", "CLP", "TWD"]);

function money(n: number, currency: string) {
  const digits = ZERO_DECIMAL.has(currency) || n >= 100 ? 0 : 2;
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "symbol", maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(n);
  } catch {
    return `${currency} ${n.toLocaleString("en", { maximumFractionDigits: digits })}`;
  }
}

const plain = (n: number, currency: string) => n.toLocaleString("en", { maximumFractionDigits: ZERO_DECIMAL.has(currency) || n >= 100 ? 0 : 2 });
/** Home-currency amounts read better rounded: 10.4 -> "10", 3.456 -> "3.5". */
const home = (n: number) => (n >= 10 ? Math.round(n).toLocaleString("en") : n.toLocaleString("en", { maximumFractionDigits: 1 }));

function range(min: number, max: number | null, fmtFirst: (n: number) => string, fmtRest: (n: number) => string) {
  if (max == null || Math.round(max) === Math.round(min)) return fmtFirst(min);
  return `${fmtFirst(min)}–${fmtRest(max)}`;
}

const PER = { person: " per person", group: " per group", item: " each" } as const;

/**
 * "¥1,300–1,700 per person (SGD: 10–14)". The home-currency part uses the trip's exchange rate when it has one
 * for this currency, otherwise the model's own rough conversion, marked "~". Nothing is shown when neither exists.
 */
export function formatPrice(price: Spot["price"], fx: Fx, baseCurrency: string): string | null {
  if (!price) return null;
  const c = price.currency.toUpperCase();
  const local = `${range(price.min, price.max, (n) => money(n, c), (n) => plain(n, c))}${price.per ? PER[price.per] : ""}`;
  if (c === baseCurrency) return local;

  let lo: number | null = null;
  let hi: number | null = null;
  let approx = false;
  if (fx && fx.from === c && fx.to === baseCurrency) {
    lo = price.min * fx.rate;
    hi = price.max == null ? null : price.max * fx.rate;
  } else if (price.approxBaseMin != null) {
    lo = price.approxBaseMin;
    hi = price.approxBaseMax;
    approx = true;
  }
  if (lo == null) return local;
  return `${local} (${baseCurrency}: ${approx ? "~" : ""}${range(lo, hi, home, home)})`;
}
