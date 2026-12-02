import { fromCents, toCents } from "./money";

export type LedgerTransaction = {
  id: string;
  paidBy: string; // member id
  amountBase: number; // in the trip's base currency
  splits: { memberId: string; shareBase: number }[];
};

export type Balance = {
  memberId: string;
  paidCents: number; // money this member put in
  owedCents: number; // share of costs this member is responsible for
  netCents: number; // paid - owed: positive = is owed money, negative = owes money
};

export type Transfer = { from: string; to: string; amountCents: number };

/**
 * Per-member balances. A settlement payment is stored as an ordinary
 * transaction (payer pays X, the recipient is the only split), so it needs no
 * special case: it raises the payer's net and lowers the recipient's.
 */
export function computeBalances(memberIds: string[], transactions: LedgerTransaction[]): Balance[] {
  const map = new Map<string, Balance>();
  for (const id of memberIds) map.set(id, { memberId: id, paidCents: 0, owedCents: 0, netCents: 0 });
  const get = (id: string) => {
    const b = map.get(id);
    if (!b) throw new Error(`transaction refers to unknown member ${id}`);
    return b;
  };

  for (const t of transactions) {
    const total = toCents(t.amountBase);
    const splitTotal = t.splits.reduce((s, x) => s + toCents(x.shareBase), 0);
    if (splitTotal !== total) {
      throw new Error(`transaction ${t.id}: splits (${fromCents(splitTotal)}) do not add up to ${t.amountBase}`);
    }
    get(t.paidBy).paidCents += total;
    for (const s of t.splits) get(s.memberId).owedCents += toCents(s.shareBase);
  }
  for (const b of map.values()) b.netCents = b.paidCents - b.owedCents;
  return [...map.values()];
}

/**
 * Smallest practical set of payments that clears every balance: repeatedly
 * match the biggest debtor with the biggest creditor. Deterministic (ties go
 * to the lower member id).
 */
export function simplifyDebts(balances: Balance[]): Transfer[] {
  const creditors = balances.filter((b) => b.netCents > 0).map((b) => ({ id: b.memberId, left: b.netCents }));
  const debtors = balances.filter((b) => b.netCents < 0).map((b) => ({ id: b.memberId, left: -b.netCents }));
  const byBiggest = (a: { id: string; left: number }, b: { id: string; left: number }) =>
    b.left - a.left || a.id.localeCompare(b.id);

  const transfers: Transfer[] = [];
  creditors.sort(byBiggest);
  debtors.sort(byBiggest);
  while (creditors.length && debtors.length) {
    const c = creditors[0];
    const d = debtors[0];
    const amount = Math.min(c.left, d.left);
    transfers.push({ from: d.id, to: c.id, amountCents: amount });
    c.left -= amount;
    d.left -= amount;
    if (c.left === 0) creditors.shift();
    if (d.left === 0) debtors.shift();
    creditors.sort(byBiggest);
    debtors.sort(byBiggest);
  }
  return transfers;
}

/** Total spend per place (for the "how much did we spend here" view). Settlements are excluded by the caller. */
export function spendByPlace(
  rows: { placeId: string | null; amountBase: number }[],
): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (!r.placeId) continue;
    out.set(r.placeId, fromCents((out.get(r.placeId) ? toCents(out.get(r.placeId)!) : 0) + toCents(r.amountBase)));
  }
  return out;
}
