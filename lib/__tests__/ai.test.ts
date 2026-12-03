import { describe, expect, it } from "vitest";
import { dayForItem, normalizeBookingType, zonedToIso } from "../ai/booking";
import { extractJson } from "../ai/opencode";
import { bookingResultSchema, type BookingItem, spotsResultSchema } from "../ai/schemas";

describe("zonedToIso", () => {
  it("uses the trip's own offset, not always Japan", () => {
    expect(zonedToIso("2027-03-15T10:00", "Asia/Shanghai")).toBe("2027-03-15T02:00:00.000Z");
    expect(zonedToIso("2027-03-15T10:00", "Asia/Tokyo")).toBe("2027-03-15T01:00:00.000Z");
    expect(zonedToIso("2027-03-15T10:00", "Asia/Singapore")).toBe("2027-03-15T02:00:00.000Z");
  });
  it("returns null for garbage", () => {
    expect(zonedToIso("not a date", "Asia/Tokyo")).toBeNull();
  });
});

describe("dayForItem", () => {
  const days = [
    { id: "d1", date: "2027-03-14" },
    { id: "d2", date: "2027-03-15" },
  ];
  it("matches by date, with or without a time", () => {
    expect(dayForItem({ startLocal: "2027-03-15T09:30" }, days)).toBe("d2");
    expect(dayForItem({ startLocal: "2027-03-14" }, days)).toBe("d1");
  });
  it("is null when outside the trip or undated", () => {
    expect(dayForItem({ startLocal: "2027-04-01T09:30" }, days)).toBeNull();
    expect(dayForItem({ startLocal: null }, days)).toBeNull();
  });
});

describe("extractJson", () => {
  it("handles fenced and chatty replies", () => {
    expect(extractJson('Sure!\n```json\n{"items":[]}\n```')).toEqual({ items: [] });
    expect(extractJson('Here: {"a":1} done')).toEqual({ a: 1 });
  });
  it("throws when there is no JSON", () => {
    expect(() => extractJson("sorry, no")).toThrow();
  });
});

describe("schemas", () => {
  const item = { type: "hotel", title: "Check-in", placeName: "Hotel X", destinationName: null, address: null, startLocal: "2027-03-14", endLocal: null, confirmationCode: "ABC", details: null, priceAmount: null, priceCurrency: null };
  it("accepts a booking with a date-only start", () => {
    expect(bookingResultSchema.safeParse({ items: [item] }).success).toBe(true);
  });
  it("rejects a malformed date and unknown types", () => {
    expect(bookingResultSchema.safeParse({ items: [{ ...item, startLocal: "14/03/2027" }] }).success).toBe(false);
    expect(bookingResultSchema.safeParse({ items: [{ ...item, type: "spaceship" }] }).success).toBe(false);
  });
  it("accepts an empty spots result", () => {
    expect(spotsResultSchema.safeParse({ summary: "none", spots: [], caveats: null }).success).toBe(true);
  });
});

import { ArrayItemExtractor } from "../ai/stream";

describe("ArrayItemExtractor", () => {
  const doc = '{"summary":"s","spots":[{"name":"A","route":{"steps":[{"mode":"walk"}]}},{"name":"B, with \\"quotes\\" and } braces"}],"caveats":null}';
  it("emits each item as soon as it is complete, however the text is chunked", () => {
    for (const size of [1, 3, 7, 50, doc.length]) {
      const x = new ArrayItemExtractor("spots");
      const got: unknown[] = [];
      for (let i = 0; i < doc.length; i += size) got.push(...x.feed(doc.slice(i, i + size)));
      expect(got).toEqual([{ name: "A", route: { steps: [{ mode: "walk" }] } }, { name: 'B, with "quotes" and } braces' }]);
    }
  });
  it("emits nothing before the array starts or for an unfinished item", () => {
    const x = new ArrayItemExtractor("spots");
    expect(x.feed('{"summary":"hi')).toEqual([]);
    expect(x.feed('","spots":[{"name":"A"')).toEqual([]);
    expect(x.feed("}")).toEqual([{ name: "A" }]);
  });
});

describe("normalizeBookingType", () => {
  const base: BookingItem = { type: "train", title: "Tokyo Disney Resort Park Ticket", placeName: "Tokyo Disneyland", destinationName: null, address: null, startLocal: "2027-02-05", endLocal: null, confirmationCode: null, details: "1-Day Passport (Tokyo Disneyland)", priceAmount: null, priceCurrency: null };
  it("turns a theme-park ticket mislabelled as a train into an activity", () => {
    expect(normalizeBookingType(base).type).toBe("activity");
  });
  it("leaves a real train journey alone", () => {
    const real = { ...base, title: "Shinkansen Nozomi 15", placeName: "Tokyo", destinationName: "Shin-Osaka", details: "Ticket, seat 7A" };
    expect(normalizeBookingType(real).type).toBe("train");
  });
  it("leaves a train with no destination and no attraction wording alone", () => {
    expect(normalizeBookingType({ ...base, title: "Rail ticket", placeName: "Tokyo Station", details: null }).type).toBe("train");
  });
});
