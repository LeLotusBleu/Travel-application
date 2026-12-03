import { toLocalIso } from "../time";
import type { BookingItem } from "./schemas";

/** "2027-03-15T10:00" as wall-clock time in `timeZone` -> ISO instant. */
export function zonedToIso(local: string, timeZone: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const asUtc = Date.parse(`${local}:00Z`);
  if (Number.isNaN(asUtc)) return null;
  const shown = toLocalIso(new Date(asUtc).toISOString(), timeZone);
  if (!shown) return null;
  return new Date(asUtc - (Date.parse(`${shown}Z`) - asUtc)).toISOString();
}

/** Which trip day (by date) a booking item belongs to, or null when outside the trip. */
export function dayForItem(item: Pick<BookingItem, "startLocal">, days: { id: string; date: string }[]): string | null {
  if (!item.startLocal) return null;
  return days.find((d) => d.date === item.startLocal!.slice(0, 10))?.id ?? null;
}

export const PLACE_KIND: Record<BookingItem["type"], "hub" | "hotel" | "site" | "restaurant"> = {
  flight: "hub",
  train: "hub",
  bus: "hub",
  ferry: "hub",
  car: "hub",
  hotel: "hotel",
  restaurant: "restaurant",
  activity: "site",
  other: "site",
};

/** Text saved on the place/stop so confirmation numbers travel with the itinerary. */
export function bookingNote(item: BookingItem): string {
  const bits = [item.details, item.confirmationCode ? `Confirmation: ${item.confirmationCode}` : null, item.endLocal ? `Until ${item.endLocal.replace("T", " ")}` : null];
  return bits.filter(Boolean).join(" · ").slice(0, 480);
}

const ATTRACTION = /\b(?:theme ?park|amusement park|disney(?:land|sea)?|universal studios|passport|admission|entry ticket|museum|aquarium|observatory|zoo|tour|show|concert|attraction|day pass|park ticket)\b|パスポート|入園|ディズニー|ユニバーサル/i;

/**
 * Models sometimes call an attraction or admission ticket a "train" because it says "ticket".
 * Transport needs somewhere to go: a train/bus/ferry/car with no destination that reads like an
 * admission ticket is an activity.
 */
export function normalizeBookingType(item: BookingItem): BookingItem {
  const transport = item.type === "train" || item.type === "bus" || item.type === "ferry" || item.type === "car";
  if (!transport || item.destinationName) return item;
  const text = [item.title, item.placeName, item.details].filter(Boolean).join(" ");
  return ATTRACTION.test(text) ? { ...item, type: "activity" } : item;
}
