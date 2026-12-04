import { z } from "zod";

// All fields are required (nullable when unknown): strict structured output needs that.
const ymdHm = z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/);

export const bookingItemSchema = z.object({
  type: z.enum(["flight", "hotel", "train", "bus", "ferry", "car", "restaurant", "activity", "other"]),
  title: z.string().min(1).max(200),
  /** Where it happens / departs from: hotel name, airport, station, venue. */
  placeName: z.string().min(1).max(200),
  /** Where it arrives, for flights, trains and other transport; null otherwise. */
  destinationName: z.string().max(200).nullable(),
  address: z.string().max(300).nullable(),
  /** Local wall clock YYYY-MM-DDTHH:mm, or just YYYY-MM-DD when no time is printed; null when no date. */
  startLocal: ymdHm.nullable(),
  endLocal: ymdHm.nullable(),
  confirmationCode: z.string().max(60).nullable(),
  /** e.g. "CZ3081, seat 24A, 2 passengers". */
  details: z.string().max(400).nullable(),
  priceAmount: z.number().nonnegative().nullable(),
  priceCurrency: z.string().length(3).nullable(),
});
export type BookingItem = z.infer<typeof bookingItemSchema>;

export const bookingResultSchema = z.object({ items: z.array(bookingItemSchema).max(12) });
export type BookingResult = z.infer<typeof bookingResultSchema>;

/** Must match the category options in the finances form. */
export const EXPENSE_CATEGORIES = ["food", "shopping", "activity", "transport", "accommodation", "flights", "other"] as const;

export const receiptItemSchema = z.object({
  merchant: z.string().min(1).max(200),
  /** Grand total paid, tax included; null when not legible. */
  amount: z.number().nonnegative().nullable(),
  currency: z.string().length(3).nullable(),
  category: z.enum(EXPENSE_CATEGORIES),
});
export type ReceiptItem = z.infer<typeof receiptItemSchema>;

export const receiptResultSchema = z.object({ items: z.array(receiptItemSchema).max(1) });

export const ROUTE_MODES = ["walk", "train", "bus", "express", "taxi", "other"] as const;

export const routeStepSchema = z.object({
  mode: z.enum(ROUTE_MODES),
  /** e.g. "Metro Line 3 from Tianhe Sports Centre to Panyu Square". */
  text: z.string().max(180),
  minutes: z.number().int().min(0).max(600).nullable(),
});
export type RouteStep = z.infer<typeof routeStepSchema>;

export const spotSchema = z.object({
  name: z.string().min(1).max(200),
  /** Name in the local script (e.g. Chinese/Japanese), for map searches and taxi drivers. */
  nameLocal: z.string().max(200).nullable(),
  kind: z.enum(["site", "restaurant"]),
  category: z.string().max(60).nullable(),
  city: z.string().max(100).nullable(),
  /** One or two sentences: what it is and what to order or see. */
  recommendation: z.string().max(500),
  /**
   * Rough cost in the local currency (ISO code). The UI shows it as "¥1,300–1,700 per person (SGD: 10–14)":
   * with the trip's exchange rate when it has one, else the model's own approximate conversion below.
   */
  price: z
    .object({
      currency: z.string().length(3),
      min: z.number().nonnegative(),
      max: z.number().nonnegative().nullable(),
      per: z.enum(["person", "group", "item"]).nullable(),
      /** The model's rough conversion into the trip's base currency; null when unsure. */
      approxBaseMin: z.number().nonnegative().nullable(),
      approxBaseMax: z.number().nonnegative().nullable(),
    })
    .nullable(),
  bestTime: z.string().max(160).nullable(),
  /** From the traveller's starting point: the steps, in order. An estimate. */
  route: z
    .object({
      totalMinutes: z.number().int().min(0).max(900).nullable(),
      costEstimate: z.string().max(120).nullable(),
      steps: z.array(routeStepSchema).max(8),
    })
    .nullable(),
  /** What in the video or caption points to this place. */
  evidence: z.string().max(240),
  confidence: z.enum(["high", "medium", "low"]),
});
export type Spot = z.infer<typeof spotSchema>;

export const spotsResultSchema = z.object({
  summary: z.string().max(400),
  spots: z.array(spotSchema).max(10),
  caveats: z.string().max(400).nullable(),
});
export type SpotsResult = z.infer<typeof spotsResultSchema>;
