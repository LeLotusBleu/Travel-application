import { describe, expect, it, vi } from "vitest";
import { geocodePlace, mapLimit } from "../ai/geocode";
import { DEMO_PINS, DEMO_PLAN } from "../ai/demo-plan";
import { buildImportPayload, parseItinerary } from "../import";
import { planToItinerary } from "../ai/trip-from-image";

const ok = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

describe("geocodePlace (mocked Google)", () => {
  it("returns the first match and asks with name and city", async () => {
    const f = ok({ places: [{ location: { latitude: 35.0, longitude: 135.7 }, formattedAddress: "Kyoto" }] });
    expect(await geocodePlace("Kinkaku-ji", "Kyoto", null, { key: "k", fetchImpl: f })).toEqual({ lat: 35.0, lng: 135.7, address: "Kyoto" });
    const body = JSON.parse((vi.mocked(f).mock.calls[0][1] as RequestInit).body as string);
    expect(body.textQuery).toBe("Kinkaku-ji, Kyoto");
  });
  it("returns null with no key, no match, an error status or a thrown error", async () => {
    expect(await geocodePlace("x", null, null, { key: "" })).toBeNull();
    expect(await geocodePlace("x", null, null, { key: "k", fetchImpl: ok({}) })).toBeNull();
    expect(await geocodePlace("x", null, null, { key: "k", fetchImpl: vi.fn(async () => new Response("no", { status: 403 })) as unknown as typeof fetch })).toBeNull();
    expect(await geocodePlace("x", null, null, { key: "k", fetchImpl: vi.fn(async () => { throw new Error("net"); }) as unknown as typeof fetch })).toBeNull();
  });
});

describe("mapLimit", () => {
  it("keeps order and never exceeds the limit", async () => {
    let live = 0, peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
      live++; peak = Math.max(peak, live);
      await new Promise((r) => setTimeout(r, 5));
      live--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12]);
    expect(peak).toBeLessThanOrEqual(2);
  });
});

describe("demo plan (AI_MOCK)", () => {
  const payload = buildImportPayload(parseItinerary(planToItinerary(DEMO_PLAN, "SGD")));
  it("imports cleanly: 4 days, every stop kept, times in Japan", () => {
    expect(payload.days).toHaveLength(4);
    expect(payload.days.flatMap((d) => d.stops)).toHaveLength(DEMO_PLAN.days.flatMap((d) => d.stops).length);
    expect(payload.days[0].stops[0].planned_start).toBe("2027-11-12T02:20:00.000Z");
  });
  it("has a demo pin for every place", () => {
    for (const p of DEMO_PLAN.places) expect(DEMO_PINS[p.name], p.name).toBeDefined();
  });
});
