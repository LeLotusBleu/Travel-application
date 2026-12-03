import type { Spot } from "@/lib/ai/schemas";
import { loadGoogleMaps } from "../MapView";
import type { Found } from "./SpotCard";

export type Origin = { placeId: string | null; name: string; nameLocal: string | null; address: string | null; city: string | null; lat: number | null; lng: number | null };

const PRICE: Record<string, number> = { INEXPENSIVE: 1, MODERATE: 2, EXPENSIVE: 3, VERY_EXPENSIVE: 4 };

async function lookup(spot: Spot, origin: Origin | null): Promise<Found | null> {
  try {
    await loadGoogleMaps();
    const { Place } = (await google.maps.importLibrary("places")) as google.maps.PlacesLibrary;
    const query = [spot.nameLocal ?? spot.name, spot.city ?? origin?.city].filter(Boolean).join(" ");
    const { places } = await Place.searchByText({
      textQuery: query,
      fields: ["displayName", "location", "formattedAddress", "rating", "userRatingCount", "priceLevel", "googleMapsURI", "photos"],
      maxResultCount: 1,
      ...(origin?.lat != null && origin.lng != null ? { locationBias: { center: { lat: origin.lat, lng: origin.lng }, radius: 20000 } } : {}),
    });
    const p = places[0];
    if (!p?.location) return null;
    return {
      lat: p.location.lat(),
      lng: p.location.lng(),
      address: p.formattedAddress ?? null,
      rating: p.rating ?? null,
      ratings: p.userRatingCount ?? null,
      price: p.priceLevel ? (PRICE[p.priceLevel] ?? null) : null,
      url: p.googleMapsURI ?? null,
      photo: p.photos?.[0]?.getURI({ maxWidth: 900 }) ?? null,
    };
  } catch {
    return null; // no key, API off, or no match: the AI text and the maps link still work
  }
}

/** Google details are a bonus. Never wait on them for longer than 8 seconds. */
export function findOnGoogle(spot: Spot, origin: Origin | null): Promise<Found | null> {
  return Promise.race([lookup(spot, origin), new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
}

export function directionsUrl(spot: Spot, found: Found | null | undefined, origin: Origin | null) {
  const dest = found ? `${found.lat},${found.lng}` : [spot.nameLocal ?? spot.name, spot.city].filter(Boolean).join(" ");
  const from = origin ? [origin.nameLocal ?? origin.name, origin.address, origin.city].filter(Boolean).join(" ") : "";
  return `https://www.google.com/maps/dir/?api=1${from ? `&origin=${encodeURIComponent(from)}` : ""}&destination=${encodeURIComponent(dest)}&travelmode=transit`;
}
