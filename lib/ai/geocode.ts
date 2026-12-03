import { inJapan } from "../japan";

export type Pin = { lat: number; lng: number; address: string | null };
type Fetch = typeof fetch;

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";

/** The browser key also works server-side for Places (New) when it has no referrer restriction. */
export const googleKey = () => process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

/** Best Google match for "name, city", or null (no key, no match, API error, timeout). Never throws. */
export async function geocodePlace(name: string, city: string | null, address: string | null, opts: { key?: string; fetchImpl?: Fetch; timeoutMs?: number } = {}): Promise<Pin | null> {
  const key = opts.key ?? googleKey();
  if (!key) return null;
  const f = opts.fetchImpl ?? fetch;
  try {
    const res = await f(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key, "x-goog-fieldmask": "places.location,places.formattedAddress" },
      body: JSON.stringify({ textQuery: [name, address ?? city].filter(Boolean).join(", "), regionCode: "JP", maxResultCount: 1 }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 6000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { places?: { location?: { latitude?: number; longitude?: number }; formattedAddress?: string }[] };
    const p = data.places?.[0];
    const lat = p?.location?.latitude;
    const lng = p?.location?.longitude;
    if (typeof lat !== "number" || typeof lng !== "number") return null;
    if (!inJapan(lat, lng)) return null; // the app only covers Japan
    return { lat, lng, address: p?.formattedAddress ?? null };
  } catch {
    return null;
  }
}

/** Run `fn` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}
