// All money maths is done in integer cents so splits always add up exactly.

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) throw new Error("amount must be a finite number");
  // toPrecision(15) strips binary float noise such as 1.005 * 100 = 100.49999999999999
  return Math.round(parseFloat((amount * 100).toPrecision(15)));
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Split `totalCents` across `weights` (any non-negative numbers) so that the
 * parts sum to exactly `totalCents`. Uses the largest-remainder method; ties
 * (including the equal-split case) go to the earliest entries, so the result
 * is deterministic.
 */
export function allocateCents(totalCents: number, weights: number[]): number[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) throw new Error("totalCents must be a non-negative integer");
  if (weights.length === 0) throw new Error("need at least one weight");
  if (weights.some((w) => !Number.isFinite(w) || w < 0)) throw new Error("weights must be non-negative numbers");
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new Error("weights must not all be zero");

  const exact = weights.map((w) => (totalCents * w) / sum);
  const floors = exact.map((x) => Math.floor(x + 1e-9));
  let remainder = totalCents - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x + 1e-9) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  const result = [...floors];
  for (let k = 0; remainder > 0; k = (k + 1) % order.length, remainder--) {
    // Never hand a cent to someone whose weight is zero.
    let idx = order[k].i;
    let guard = 0;
    while (weights[idx] === 0 && guard++ < order.length) {
      k = (k + 1) % order.length;
      idx = order[k].i;
    }
    result[idx] += 1;
  }
  return result;
}

export type SplitInput = { memberId: string; weight?: number };
export type SplitShare = { memberId: string; shareCents: number };

/** Equal split (weights default to 1) or weighted split among the given members. */
export function splitAmount(totalCents: number, members: SplitInput[]): SplitShare[] {
  if (members.length === 0) throw new Error("need at least one member to split between");
  const ids = new Set(members.map((m) => m.memberId));
  if (ids.size !== members.length) throw new Error("duplicate member in split");
  const parts = allocateCents(totalCents, members.map((m) => m.weight ?? 1));
  return members.map((m, i) => ({ memberId: m.memberId, shareCents: parts[i] }));
}

/** Convert an amount in `currency` to the base currency at `rate` (1 unit = rate base units). */
export function convertToBaseCents(amount: number, rate: number): number {
  if (!(rate > 0)) throw new Error("rate must be positive");
  return toCents(amount * rate);
}

export function formatMoney(amount: number, currency: string): string {
  const digits = currency === "JPY" ? 0 : 2;
  return new Intl.NumberFormat("en-SG", { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
}
