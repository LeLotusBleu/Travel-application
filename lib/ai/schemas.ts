import { z } from "zod";

// All fields are required (nullable when unknown): strict structured output needs that.
const ymdHm = z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/);

export const bookingItemSchema = z.object({
  type: z.enum(["flight", "hotel", "train", "bus", "ferry", "car", "restaurant", "activity", "other"]),
  title: z.string().min(1).max(200),
  /** Where it happens / departs from: hotel name, airport, station, venue. */
  placeName: z.string().min(1).max(200),
  address: z.string().max(300).nullable(),
  /** Local wall clock YYYY-MM-DDTHH:mm, or just YYYY-MM-DD when no time is printed; null when no date. */
  startLocal: ymdHm.nullable(),
  endLocal: ymdHm.nullable(),
  confirmationCode: z.string().max(60).nullable(),
  /** e.g. "CZ3081 CAN to SIN, seat 24A". */
  details: z.string().max(400).nullable(),
  priceAmount: z.number().nonnegative().nullable(),
  priceCurrency: z.string().length(3).nullable(),
});
export type BookingItem = z.infer<typeof bookingItemSchema>;

export const bookingResultSchema = z.object({ items: z.array(bookingItemSchema).max(12) });
export type BookingResult = z.infer<typeof bookingResultSchema>;

export const spotSchema = z.object({
  name: z.string().min(1).max(200),
  /** Name in the local script (e.g. Chinese/Japanese), for map searches and taxi drivers. */
  nameLocal: z.string().max(200).nullable(),
  kind: z.enum(["site", "restaurant"]),
  category: z.string().max(60).nullable(),
  city: z.string().max(100).nullable(),
  /** One or two sentences: what it is and what to order or see. */
  recommendation: z.string().max(500),
  /** Rough cost per person, as an estimate, e.g. "about CNY 60-90 per person". */
  priceEstimate: z.string().max(160).nullable(),
  bestTime: z.string().max(160).nullable(),
  /** Plain-language route from the origin: mode, line/bus, rough time. An estimate. */
  howToGetThere: z.string().max(500).nullable(),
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
