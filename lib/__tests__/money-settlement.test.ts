import { describe, expect, it } from "vitest";
import { allocateCents, convertToBaseCents, splitAmount, toCents } from "../money";
import { computeBalances, simplifyDebts, type LedgerTransaction } from "../settlement";

describe("money", () => {
  it("converts to cents without float noise", () => {
    expect(toCents(1.005)).toBe(101);
    expect(toCents(216.81)).toBe(21681);
    expect(toCents(0.1 + 0.2)).toBe(30);
  });

  it("splits 100.00 three ways and always sums exactly", () => {
    const parts = allocateCents(10000, [1, 1, 1]);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it("is deterministic and exact for many totals and weights", () => {
    for (let total = 0; total < 500; total += 7) {
      for (const w of [[1, 1], [1, 2, 3], [5, 3, 2, 1], [0.5, 0.5, 1]]) {
        const parts = allocateCents(total, w);
        expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
        expect(parts).toEqual(allocateCents(total, w));
      }
    }
  });

  it("never gives cents to a zero-weight member", () => {
    expect(allocateCents(101, [1, 0, 1])).toEqual([51, 0, 50]);
  });

  it("rejects empty or all-zero weights", () => {
    expect(() => allocateCents(100, [])).toThrow();
    expect(() => allocateCents(100, [0, 0])).toThrow();
  });

  it("splitAmount rejects duplicate members", () => {
    expect(() => splitAmount(100, [{ memberId: "a" }, { memberId: "a" }])).toThrow();
  });

  it("converts yen to SGD cents", () => {
    expect(convertToBaseCents(27000, 0.00803)).toBe(21681);
  });
});

const tx = (id: string, paidBy: string, amount: number, splits: Record<string, number>): LedgerTransaction => ({
  id,
  paidBy,
  amountBase: amount,
  splits: Object.entries(splits).map(([memberId, shareBase]) => ({ memberId, shareBase })),
});

describe("settlement", () => {
  it("one person pays everything for two: the other owes half", () => {
    const b = computeBalances(["a", "b"], [tx("1", "a", 100, { a: 50, b: 50 })]);
    expect(b.find((x) => x.memberId === "a")!.netCents).toBe(5000);
    expect(b.find((x) => x.memberId === "b")!.netCents).toBe(-5000);
    expect(simplifyDebts(b)).toEqual([{ from: "b", to: "a", amountCents: 5000 }]);
  });

  it("a settlement payment clears the debt", () => {
    const expense = tx("1", "a", 100, { a: 50, b: 50 });
    const settle = tx("2", "b", 50, { a: 50 }); // b pays a 50
    const b = computeBalances(["a", "b"], [expense, settle]);
    expect(b.every((x) => x.netCents === 0)).toBe(true);
    expect(simplifyDebts(b)).toEqual([]);
  });

  it("an expense paid by and owed by the same person creates no debt", () => {
    const b = computeBalances(["a", "b"], [tx("1", "a", 216.81, { a: 216.81 })]);
    expect(simplifyDebts(b)).toEqual([]);
  });

  it("net balances always sum to zero with uneven splits", () => {
    const b = computeBalances(
      ["a", "b", "c"],
      [tx("1", "a", 100, { a: 33.34, b: 33.33, c: 33.33 }), tx("2", "b", 45.5, { a: 10.5, c: 35 }), tx("3", "c", 12, { b: 12 })],
    );
    expect(b.reduce((s, x) => s + x.netCents, 0)).toBe(0);
    const transfers = simplifyDebts(b);
    // applying the transfers clears everyone
    const net = new Map(b.map((x) => [x.memberId, x.netCents]));
    for (const t of transfers) {
      net.set(t.from, net.get(t.from)! + t.amountCents);
      net.set(t.to, net.get(t.to)! - t.amountCents);
    }
    expect([...net.values()].every((v) => v === 0)).toBe(true);
    expect(transfers.length).toBeLessThanOrEqual(2);
  });

  it("throws when splits do not add up or the member is unknown", () => {
    expect(() => computeBalances(["a"], [tx("1", "a", 100, { a: 99 })])).toThrow(/do not add up/);
    expect(() => computeBalances(["a"], [tx("1", "x", 10, { a: 10 })])).toThrow(/unknown member/);
  });
});
