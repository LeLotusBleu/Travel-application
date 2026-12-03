import { describe, expect, it } from "vitest";
import { formatPrice } from "../../components/ai/price";

const fx = { from: "JPY", to: "SGD", rate: 0.00803 };
const base = { per: "person" as const, approxBaseMin: null, approxBaseMax: null };

describe("formatPrice", () => {
  it("shows local currency then SGD using the trip's exchange rate", () => {
    expect(formatPrice({ currency: "JPY", min: 1300, max: 1700, ...base }, fx, "SGD")).toBe("¥1,300–1,700 per person (SGD: 10–14)");
  });
  it("uses one decimal for small home-currency amounts", () => {
    expect(formatPrice({ currency: "JPY", min: 400, max: null, ...base }, fx, "SGD")).toBe("¥400 per person (SGD: 3.2)");
  });
  it("falls back to the model's approximate conversion, marked with ~, when there is no rate for that currency", () => {
    const p = { currency: "CNY", min: 70, max: 100, per: "person" as const, approxBaseMin: 13, approxBaseMax: 19 };
    expect(formatPrice(p, fx, "SGD")).toBe("CN¥70–100 per person (SGD: ~13–19)");
  });
  it("shows only the local price when it cannot convert", () => {
    expect(formatPrice({ currency: "CNY", min: 70, max: 100, ...base }, null, "SGD")).toBe("CN¥70–100 per person");
  });
  it("does not convert when the price is already in the trip's currency", () => {
    expect(formatPrice({ currency: "SGD", min: 12, max: 16, ...base }, fx, "SGD")?.replace(/\s/g, " ")).toBe("SGD 12–16 per person");
  });
  it("returns null with no price", () => {
    expect(formatPrice(null, fx, "SGD")).toBeNull();
  });
});
