import { z } from "zod";
import { inJapan, JAPAN_ONLY } from "./japan";
import { convertToBaseCents, fromCents } from "./money";

// ---------------------------------------------------------------- input file
// Lenient on purpose: unknown fields are kept (passthrough) and copied into `meta`.
const coord = z.number().finite().nullable().optional();

const placeBase = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    lat: coord,
    lng: coord,
    coordsApprox: z.boolean().optional(),
    needsGeocoding: z.boolean().optional(),
    address: z.string().nullable().optional(),
    category: z.string().optional(),
    durationMin: z.number().nullable().optional(),
    notes: z.string().nullable().optional(),
  })
  .passthrough();

const stopSchema = z
  .object({
    ref: z.string().min(1),
    plannedStart: z.string().nullable().optional(),
    time: z.string().nullable().optional(),
    fixed: z.boolean().optional(),
    optional: z.boolean().optional(),
    note: z.string().nullable().optional(),
    travelFromPrevious: z.unknown().optional(),
  })
  .passthrough();

const expenseSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    category: z.string().optional(),
    amount: z.number().nullable().optional(),
    currency: z.string().optional(),
    originalAmount: z.number().optional(),
    originalCurrency: z.string().optional(),
    amountSGD: z.number().optional(),
    estimated: z.boolean().optional(),
    paidBy: z.string().nullable().optional(),
    linkedHotel: z.string().optional(),
  })
  .passthrough();

export const itinerarySchema = z.object({
  schemaVersion: z.string().optional(),
  trip: z
    .object({
      name: z.string().min(1),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      baseCurrency: z.string().length(3).default("SGD"),
      timezone: z.string().default("Asia/Tokyo"),
      fx: z
        .object({ from: z.string(), to: z.string(), rate: z.number().positive() })
        .passthrough()
        .optional(),
      travelers: z.array(z.object({ id: z.string(), label: z.string() }).passthrough()).min(1),
    })
    .passthrough(),
  hubs: z.array(placeBase).default([]),
  hotels: z.array(placeBase).default([]),
  sites: z.array(placeBase).default([]),
  restaurants: z.array(placeBase).default([]),
  days: z
    .array(
      z
        .object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          title: z.string().optional(),
          city: z.string().optional(),
          notes: z.string().nullable().optional(),
          stops: z.array(stopSchema).default([]),
        })
        .passthrough(),
    )
    .default([]),
  expenses: z.array(expenseSchema).default([]),
});

export type Itinerary = z.infer<typeof itinerarySchema>;

// ------------------------------------------------------------ database payload
export type ImportPayload = {
  trip: {
    name: string;
    start_date: string;
    end_date: string;
    base_currency: string;
    timezone: string;
    fx: unknown;
    source: unknown;
  };
  extra_members: { label: string }[];
  places: Record<string, unknown>[];
  days: {
    date: string;
    title?: string;
    city?: string;
    notes?: string | null;
    stops: Record<string, unknown>[];
  }[];
  budget_items: Record<string, unknown>[];
  /** Already-paid costs. member_index 0 = the importing user, 1.. = placeholder travelers. */
  transactions: Record<string, unknown>[];
};

const KINDS = [
  ["hubs", "hub"],
  ["hotels", "hotel"],
  ["sites", "site"],
  ["restaurants", "restaurant"],
] as const;

const KNOWN_PLACE_FIELDS = new Set([
  "id", "name", "lat", "lng", "coordsApprox", "needsGeocoding", "address", "category", "durationMin", "notes",
]);

export class ImportError extends Error {}

export function parseItinerary(json: unknown): Itinerary {
  const result = itinerarySchema.safeParse(json);
  if (!result.success) {
    const issues = result.error.issues.slice(0, 8).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new ImportError(`Invalid itinerary file:\n${issues.join("\n")}`);
  }
  return result.data;
}

/** Maps a validated itinerary file to the payload accepted by the import_trip() database function. */
export function buildImportPayload(it: Itinerary): ImportPayload {
  const { trip } = it;
  const base = trip.baseCurrency;
  const fxRate = trip.fx && trip.fx.to === base ? trip.fx.rate : undefined;

  // ---- places
  const places: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const [field, kind] of KINDS) {
    for (const p of it[field]) {
      if (seen.has(p.id)) throw new ImportError(`Duplicate place id "${p.id}"`);
      seen.add(p.id);
      const meta: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(p)) if (!KNOWN_PLACE_FIELDS.has(k)) meta[k] = v;
      const hasCoords = typeof p.lat === "number" && typeof p.lng === "number";
      // Hubs (the airport you fly from) may be abroad; everything you visit must be in Japan.
      if (kind !== "hub" && hasCoords && !inJapan(p.lat as number, p.lng as number)) throw new ImportError(`"${p.name}" is outside Japan. ${JAPAN_ONLY}`);
      places.push({
        key: p.id,
        kind,
        name: p.name,
        category: p.category ?? null,
        address: p.address ?? null,
        lat: hasCoords ? p.lat : null,
        lng: hasCoords ? p.lng : null,
        coords_approx: p.coordsApprox ?? false,
        needs_geocoding: p.needsGeocoding ?? !hasCoords,
        duration_min: p.durationMin ?? null,
        notes: p.notes ?? null,
        meta,
      });
    }
  }

  // ---- days and stops
  const dates = new Set<string>();
  const days = it.days.map((d) => {
    if (dates.has(d.date)) throw new ImportError(`Duplicate day ${d.date}`);
    dates.add(d.date);
    return {
      date: d.date,
      title: d.title,
      city: d.city,
      notes: d.notes ?? null,
      stops: d.stops.map((s, i) => {
        if (!seen.has(s.ref)) throw new ImportError(`Day ${d.date}: stop refers to unknown place "${s.ref}"`);
        return {
          place_key: s.ref,
          position: i,
          planned_start: s.plannedStart ?? s.time ?? null,
          fixed: s.fixed ?? false,
          optional: s.optional ?? false,
          note: s.note ?? null,
          travel: s.travelFromPrevious ?? null,
        };
      }),
    };
  });

  // ---- money
  const memberIndex = new Map(trip.travelers.map((t, i) => [t.id, i]));
  const budget_items: Record<string, unknown>[] = [];
  const transactions: Record<string, unknown>[] = [];

  for (const e of it.expenses) {
    const currency = e.originalCurrency ?? e.currency ?? base;
    const original = e.originalAmount ?? e.amount ?? null;
    let amountBase: number | null = null;
    if (e.currency === base && e.originalAmount === undefined) amountBase = e.amount ?? null;
    else if (e.amountSGD !== undefined && base === "SGD") amountBase = e.amountSGD;
    else if (original !== null && currency === base) amountBase = original;
    else if (original !== null && fxRate && currency === trip.fx?.from) amountBase = fromCents(convertToBaseCents(original, fxRate));

    const payerIdx = e.paidBy ? memberIndex.get(e.paidBy) : undefined;
    if (payerIdx !== undefined && amountBase !== null && original !== null) {
      transactions.push({
        member_index: payerIdx,
        description: e.label,
        category: e.category ?? "other",
        amount: original,
        currency,
        fx_rate: currency === base ? 1 : Number((amountBase / original).toFixed(8)),
        amount_base: amountBase,
        incurred_on: trip.startDate,
      });
    } else {
      budget_items.push({
        label: e.label,
        category: e.category ?? "other",
        amount_base: amountBase,
        original_amount: original,
        original_currency: original === null ? null : currency,
        estimated: e.estimated ?? amountBase === null,
      });
    }
  }

  return {
    trip: {
      name: trip.name,
      start_date: trip.startDate,
      end_date: trip.endDate,
      base_currency: base,
      timezone: trip.timezone,
      fx: trip.fx ?? null,
      source: { name: trip.name, schemaVersion: it.schemaVersion ?? null },
    },
    // Traveler 1 is the importing user; the others become placeholders to link later.
    extra_members: trip.travelers.slice(1).map((t) => ({ label: t.label })),
    places,
    days,
    budget_items,
    transactions,
  };
}
