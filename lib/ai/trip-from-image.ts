import { z } from "zod";
import type { Itinerary } from "../import";
import { zonedToIso } from "./booking";
import { sourceNoteFor } from "./trip-prompt";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** A place the plan mentions. `key` links days to places. */
export const planPlaceSchema = z.object({
  key: z.string().min(1),
  kind: z.enum(["hub", "hotel", "site", "restaurant"]),
  name: z.string().min(1),
  address: z.string().nullable(),
  notes: z.string().nullable(),
});
export type PlanPlace = z.infer<typeof planPlaceSchema>;

export const tripPlanSchema = z.object({
  name: z.string().min(1),
  startDate: date,
  endDate: date,
  /** IANA zone of the destination, e.g. Asia/Tokyo. */
  timezone: z.string().min(1),
  travelers: z.number().int().min(1).max(12),
  /** One or two sentences on what the plan is, for the traveller to check. */
  summary: z.string(),
  places: z.array(planPlaceSchema),
  days: z.array(
    z.object({
      date,
      title: z.string().nullable(),
      city: z.string().nullable(),
      stops: z.array(z.object({ ref: z.string(), time: z.string().nullable(), note: z.string().nullable() })),
    }),
  ),
});
export type TripPlan = z.infer<typeof tripPlanSchema>;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;


/** Turns what the model read into the itinerary the importer already understands. Unknown place refs are dropped. */
export function planToItinerary(plan: TripPlan, baseCurrency: string, source: "image" | "text" = "image"): Itinerary {
  const byKind = (k: PlanPlace["kind"]) =>
    plan.places.filter((p) => p.kind === k).map((p) => ({ id: p.key, name: p.name, address: p.address, notes: p.notes, lat: null, lng: null, needsGeocoding: true }));
  const known = new Set(plan.places.map((p) => p.key));
  const seen = new Set<string>();
  const days = plan.days
    .filter((d) => !seen.has(d.date) && (seen.add(d.date), true))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      title: d.title ?? undefined,
      city: d.city ?? undefined,
      notes: null,
      stops: d.stops.filter((s) => known.has(s.ref)).map((s) => ({ ref: s.ref, time: s.time && HHMM.test(s.time) ? zonedToIso(`${d.date}T${s.time}`, plan.timezone) : null, note: s.note })),
    }));
  return {
    schemaVersion: "1",
    trip: {
      name: plan.name,
      startDate: plan.startDate,
      endDate: plan.endDate,
      baseCurrency,
      timezone: plan.timezone,
      travelers: Array.from({ length: plan.travelers }, (_, i) => ({ id: `t${i + 1}`, label: `Traveler ${i + 1}` })),
      sourceNote: sourceNoteFor(source, plan.summary),
    },
    hubs: byKind("hub"),
    hotels: byKind("hotel"),
    sites: byKind("site"),
    restaurants: byKind("restaurant"),
    days,
    expenses: [],
  } as Itinerary;
}
