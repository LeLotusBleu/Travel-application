import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildImportPayload, ImportError, parseItinerary } from "../import";
import {
  buildRouteQuery,
  cacheKeyFor,
  fetchRoute,
  normaliseLocalTime,
  quotaState,
  summariseRoutes,
  type FetchLike,
} from "../navitime";

// data/ holds personal trip details and is not committed, so these tests run only where the file exists.
const samplePath = path.join(__dirname, "../../data/fukuoka-nagasaki-2027.json");
const hasSample = existsSync(samplePath);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sample: any = hasSample ? JSON.parse(readFileSync(samplePath, "utf8")) : null;

describe.skipIf(!hasSample)("itinerary import (real sample file)", () => {
  const payload = hasSample ? buildImportPayload(parseItinerary(sample)) : (null as never);

  it("maps places, days and travelers", () => {
    expect(payload.trip.base_currency).toBe("SGD");
    expect(payload.days).toHaveLength(9);
    expect(payload.places.length).toBe(5 + 2 + sample.sites.length + 8);
    expect(payload.extra_members).toEqual([{ label: "Traveler 2" }]);
  });

  it("every stop refers to an imported place", () => {
    const keys = new Set(payload.places.map((p) => p.key));
    for (const d of payload.days) for (const s of d.stops) expect(keys.has(s.place_key as string)).toBe(true);
  });

  it("flags places without coordinates", () => {
    const ainoshima = payload.places.find((p) => p.key === "ainoshima")!;
    expect(ainoshima.lat).toBeNull();
    expect(ainoshima.needs_geocoding).toBe(true);
  });

  it("turns the four hotel payments into per-traveler transactions in SGD", () => {
    const hotel = payload.transactions.filter((t) => t.category === "accommodation");
    expect(hotel).toHaveLength(4);
    expect(hotel.map((t) => t.amount_base).sort()).toEqual([216.81, 216.81, 332.11, 332.11]);
    expect(new Set(hotel.map((t) => t.member_index))).toEqual(new Set([0, 1]));
    expect(hotel.every((t) => t.currency === "JPY")).toBe(true);
  });

  it("keeps unpaid estimates as budget items, converted to SGD", () => {
    const rail = payload.budget_items.find((b) => String(b.label).startsWith("Fukuoka to Nagasaki"))!;
    expect(rail.amount_base).toBe(96.36);
    const flights = payload.budget_items.find((b) => b.label === "Flights SIN-FUK-SIN (return)")!;
    expect(flights.amount_base).toBeNull();
  });

  it("rejects a stop that points at an unknown place", () => {
    const bad = structuredClone(sample);
    bad.days[1].stops[0].ref = "does_not_exist";
    expect(() => buildImportPayload(parseItinerary(bad))).toThrow(ImportError);
  });

  it("rejects a malformed file with a readable message", () => {
    expect(() => parseItinerary({ trip: { name: "x" } })).toThrow(/Invalid itinerary file/);
  });
});

describe("navitime helpers", () => {
  const req = { start: { lat: 33.5859, lng: 130.4507 }, goal: { lat: 32.7445, lng: 129.8745 }, startTime: "2027-03-15T10:07:00+09:00" };

  it("builds the query the API expects", () => {
    const q = buildRouteQuery(req);
    expect(q.get("start")).toBe("33.585900,130.450700");
    expect(q.get("goal")).toBe("32.744500,129.874500");
    expect(q.get("start_time")).toBe("2027-03-15T10:07:00");
    expect(q.get("limit")).toBe("3");
  });

  it("normalises times and rejects garbage", () => {
    expect(normaliseLocalTime("2027-03-15T10:00")).toBe("2027-03-15T10:00:00");
    expect(() => normaliseLocalTime("tomorrow")).toThrow();
  });

  it("buckets nearby times into the same cache key", () => {
    const a = cacheKeyFor({ ...req, startTime: "2027-03-15T10:01:00" });
    const b = cacheKeyFor({ ...req, startTime: "2027-03-15T10:14:00" });
    const c = cacheKeyFor({ ...req, startTime: "2027-03-15T10:15:00" });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("blocks new calls at the soft limit", () => {
    expect(quotaState(449).blocked).toBe(false);
    expect(quotaState(450).blocked).toBe(true);
    expect(quotaState(1).remaining).toBe(499);
  });

  it("sends the key only in headers and surfaces auth/limit errors", async () => {
    let seen: { url: string; headers: Record<string, string> } | undefined;
    const ok: FetchLike = async (url, init) => {
      seen = { url, headers: init.headers };
      return { ok: true, status: 200, json: async () => ({ items: [] }), text: async () => "" };
    };
    await fetchRoute(req, { key: "SECRET", host: "h.example", fetchImpl: ok });
    expect(seen!.url).not.toContain("SECRET");
    expect(seen!.headers["x-rapidapi-key"]).toBe("SECRET");

    const limited: FetchLike = async () => ({ ok: false, status: 429, json: async () => ({}), text: async () => "" });
    await expect(fetchRoute(req, { key: "k", host: "h", fetchImpl: limited })).rejects.toThrow(/limit/);
    const denied: FetchLike = async () => ({ ok: false, status: 403, json: async () => ({}), text: async () => "" });
    await expect(fetchRoute(req, { key: "k", host: "h", fetchImpl: denied })).rejects.toThrow(/subscription/);
  });

  it("summarises a response shaped like the real API (call #1)", () => {
    const response = {
      items: [
        {
          summary: {
            move: {
              transit_count: 3,
              walk_distance: 1909,
              from_time: "2027-03-15T10:00:00+09:00",
              to_time: "2027-03-15T13:27:00+09:00",
              time: 207,
              reference_fare: { lowest_total_ticket: 6370, lowest_total_ic: 6370 },
            },
          },
          sections: [
            { type: "point", name: "start" },
            { type: "move", move: "walk", from_time: "2027-03-15T10:00:00+09:00", to_time: "2027-03-15T10:16:00+09:00", time: 16, distance: 1230, line_name: "徒歩" },
            { type: "point", name: "福岡空港" },
            { type: "move", move: "local_train", from_time: "2027-03-15T10:20:00+09:00", to_time: "2027-03-15T10:25:00+09:00", time: 5, line_name: "福岡市営空港線" },
            { type: "point", name: "博多" },
          ],
        },
      ],
    };
    const [r] = summariseRoutes(response);
    expect(r.minutes).toBe(207);
    expect(r.transfers).toBe(3);
    expect(r.fareYen).toBe(6370);
    expect(r.legs).toHaveLength(2);
    expect(r.legs[1]).toMatchObject({ mode: "local_train", from: "福岡空港", to: "博多" });
  });

  it("keeps the coordinates around each leg so the journey can be drawn", () => {
    const [r] = summariseRoutes({
      items: [
        {
          sections: [
            { type: "point", name: "A", coord: { lat: 33.5, lon: 130.4 } },
            { type: "move", move: "local_train", time: 5, line_name: "Line" },
            { type: "point", name: "B", coord: { lat: 33.6, lon: 130.5 } },
          ],
        },
      ],
    });
    expect(r.legs[0].fromCoord).toEqual({ lat: 33.5, lng: 130.4 });
    expect(r.legs[0].toCoord).toEqual({ lat: 33.6, lng: 130.5 });
    expect(summariseRoutes({ items: [{ sections: [{ type: "point" }, { type: "move", move: "walk" }, { type: "point" }] }] })[0].legs[0].fromCoord).toBeNull();
  });

  it("tolerates an empty or odd response", () => {
    expect(summariseRoutes({})).toEqual([]);
    expect(summariseRoutes(null)).toEqual([]);
  });
});
