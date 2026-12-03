import { describe, expect, it } from "vitest";
import { buildImportPayload, parseItinerary } from "../import";
import { planToItinerary, type TripPlan } from "../ai/trip-from-image";

const plan: TripPlan = {
  name: "Kyoto",
  startDate: "2027-11-12",
  endDate: "2027-11-13",
  timezone: "Asia/Tokyo",
  travelers: 2,
  summary: "Two days in Kyoto.",
  places: [
    { key: "p1", kind: "hotel", name: "Hotel A", address: null, notes: null },
    { key: "p2", kind: "site", name: "Temple", address: null, notes: null },
  ],
  days: [
    { date: "2027-11-13", title: null, city: "Kyoto", stops: [{ ref: "p2", time: "09:00", note: null }] },
    { date: "2027-11-12", title: "Arrive", city: "Kyoto", stops: [{ ref: "p1", time: "14:30", note: "Check in" }, { ref: "ghost", time: null, note: null }, { ref: "p2", time: "25:99", note: null }] },
  ],
};

describe("planToItinerary", () => {
  const payload = buildImportPayload(parseItinerary(planToItinerary(plan, "SGD")));
  it("sorts days, drops unknown places and bad times", () => {
    expect(payload.days.map((d) => d.date)).toEqual(["2027-11-12", "2027-11-13"]);
    expect(payload.days[0].stops.map((s) => s.place_key)).toEqual(["p1", "p2"]);
    expect(payload.days[0].stops[1].planned_start).toBeNull();
  });
  it("turns local times into timestamps in the trip's zone", () => {
    expect(payload.days[0].stops[0].planned_start).toBe("2027-11-12T05:30:00.000Z");
  });
  it("makes one traveller per person and marks places for geocoding", () => {
    expect(payload.extra_members).toHaveLength(1);
    expect(payload.places.every((p) => p.needs_geocoding)).toBe(true);
  });
});
