"use client";

import { useCallback, useEffect, useState } from "react";
import { loadGoogleMaps } from "./MapView";

export type EatOrigin = { lat: number; lng: number; label: string };

type Eatery = {
  id: string;
  name: string;
  kind: string | null;
  rating: number | null;
  ratings: number | null;
  price: number | null;
  metres: number;
  open: boolean | null;
  url: string | null;
};

type State = { status: "idle" | "loading" } | { status: "ready"; items: Eatery[]; from: string } | { status: "error"; message: string };

const RADIUS_M = 700;
const WALK_M_PER_MIN = 80;
const PRICE: Record<string, number> = { INEXPENSIVE: 1, MODERATE: 2, EXPENSIVE: 3, VERY_EXPENSIVE: 4 };

const btn = "inline-flex min-h-11 items-center justify-center rounded-lg border border-rule bg-panel px-3 py-2 text-sm font-semibold text-ink hover:border-ink-soft disabled:opacity-40";

const seg = (on: boolean) =>
  `inline-flex min-h-11 items-center justify-center rounded-md px-2 py-1.5 text-center text-sm font-semibold leading-tight disabled:opacity-40 ${on ? "bg-ink text-white" : "bg-transparent text-ink hover:bg-white"}`;

function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser can't share your location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? "Location is turned off for this site." : "Couldn't get your location.")),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

async function searchNearby(center: { lat: number; lng: number }): Promise<Eatery[]> {
  await loadGoogleMaps();
  const { Place, SearchNearbyRankPreference } = (await google.maps.importLibrary("places")) as google.maps.PlacesLibrary;
  const { places } = await Place.searchNearby({
    fields: ["id", "displayName", "location", "rating", "userRatingCount", "priceLevel", "googleMapsURI", "primaryTypeDisplayName", "regularOpeningHours", "utcOffsetMinutes", "businessStatus"],
    locationRestriction: { center, radius: RADIUS_M },
    includedPrimaryTypes: ["restaurant", "japanese_restaurant", "ramen_restaurant", "sushi_restaurant", "seafood_restaurant", "cafe"],
    maxResultCount: 20,
    rankPreference: SearchNearbyRankPreference.DISTANCE,
    language: "en",
  });
  const items = await Promise.all(
    places
      .filter((p) => p.location && p.businessStatus !== "CLOSED_PERMANENTLY")
      .map(async (p): Promise<Eatery> => {
        let open: boolean | null = null;
        try {
          open = p.regularOpeningHours ? ((await p.isOpen()) ?? null) : null;
        } catch {
          open = null;
        }
        return {
          id: p.id,
          name: p.displayName ?? "Unnamed place",
          kind: p.primaryTypeDisplayName ?? null,
          rating: p.rating ?? null,
          ratings: p.userRatingCount ?? null,
          price: p.priceLevel ? (PRICE[p.priceLevel] ?? null) : null,
          metres: Math.round(metresBetween(center, { lat: p.location!.lat(), lng: p.location!.lng() })),
          open,
          url: p.googleMapsURI ?? null,
        };
      }),
  );
  return items.sort((a, b) => a.metres - b.metres);
}

function friendlyError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/not enabled|ApiNotActivated|REQUEST_DENIED|PERMISSION_DENIED|403/i.test(msg)) return "Google Places isn't switched on for this map key yet. Enable “Places API (New)” in Google Cloud, then try again.";
  return msg || "Couldn't load nearby places. Try again in a moment.";
}

/**
 * A bottom sheet (centred dialog on desktop) listing places to eat close to the traveller.
 * Until the traveller shares their location it searches around `presetOrigin` (the day's first stop).
 */
export function NearbyEat({ open, onClose, presetOrigin }: { open: boolean; onClose: () => void; presetOrigin: EatOrigin | null }) {
  const [sort, setSort] = useState<"near" | "rated">("near");
  const [state, setState] = useState<State>({ status: "idle" });
  const [reload, setReload] = useState(0);
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);

  // Ask for the traveller's location as soon as the itinerary opens, and again each time the sheet opens.
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      currentPosition()
        .then((p) => live && setPosition(p))
        .catch(() => {});
    }, 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open]);

  const close = onClose;
  const presetLat = presetOrigin?.lat;
  const presetLng = presetOrigin?.lng;
  const presetLabel = presetOrigin?.label;
  const posLat = position?.lat;
  const posLng = position?.lng;

  const run = useCallback(async () => {
    let center: { lat: number; lng: number };
    let from: string;
    if (posLat !== undefined && posLng !== undefined) {
      center = { lat: posLat, lng: posLng };
      from = "near you";
    } else if (presetLat !== undefined && presetLng !== undefined) {
      center = { lat: presetLat, lng: presetLng };
      from = `near ${presetLabel} (share your location to search around you)`;
    } else {
      setState({ status: "error", message: "Share your location, or add a pin to this day's first stop, to find places to eat." });
      return;
    }
    try {
      setState({ status: "loading" });
      const items = await searchNearby(center);
      setState({ status: "ready", items, from });
    } catch (e) {
      setState({ status: "error", message: friendlyError(e) });
    }
  }, [posLat, posLng, presetLat, presetLng, presetLabel]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(run, 0);
    return () => clearTimeout(t);
  }, [open, run, reload]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;

  const items = state.status === "ready" ? [...state.items].sort(sort === "near" ? (a, b) => a.metres - b.metres : (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.metres - b.metres) : [];
  const busy = state.status === "idle" || state.status === "loading";

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-ink/50 lg:items-center lg:justify-center" onClick={close}>
      <div
        role="dialog"
        aria-label="Places to eat nearby"
        className="sheet-in flex max-h-[88dvh] w-full flex-col rounded-t-2xl bg-panel shadow-[0_-8px_24px_rgba(15,27,42,0.2)] lg:max-w-lg lg:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
          <h3 className="text-lg font-semibold">Eat nearby</h3>
          <button className={btn} onClick={close} autoFocus>
            Close
          </button>
        </div>

        <div className="px-4 pb-2">
          <div role="group" aria-label="Sort" className="grid grid-cols-2 gap-1 rounded-lg bg-ground p-1">
            <button className={seg(sort === "near")} aria-pressed={sort === "near"} onClick={() => setSort("near")}>
              Nearest
            </button>
            <button className={seg(sort === "rated")} aria-pressed={sort === "rated"} onClick={() => setSort("rated")}>
              Top rated
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]" aria-live="polite">
          {busy && <p className="py-6 text-base text-ink-soft">Looking for places to eat…</p>}

          {state.status === "error" && (
            <div role="alert" className="space-y-3 py-4">
              <p className="text-base font-medium text-alert">{state.message}</p>
              <div className="flex flex-wrap gap-2">
                <button className={btn} onClick={() => setReload((n) => n + 1)}>
                  Try again
                </button>
              </div>
            </div>
          )}

          {state.status === "ready" && (
            <>
              <p className="pb-2 text-sm text-ink-soft">
                {items.length} {items.length === 1 ? "place" : "places"} within {RADIUS_M} m, {state.from}
              </p>
              {items.length === 0 && <p className="py-4 text-base text-ink-soft">Nothing found this close. Try searching near a stop.</p>}
              <ul className="divide-y divide-rule">
                {items.map((p) => (
                  <li key={p.id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-balance">{p.name}</p>
                        <p className="text-sm text-ink-soft">
                          {[p.kind, p.price ? "¥".repeat(p.price) : null].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
                        {p.metres < 1000 ? `${p.metres} m` : `${(p.metres / 1000).toFixed(1)} km`}
                        <span className="block font-normal text-ink-soft">{Math.max(1, Math.round(p.metres / WALK_M_PER_MIN))} min walk</span>
                      </p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <p className="text-sm text-ink-soft">
                        {p.rating !== null ? (
                          <span className="font-semibold text-ink">
                            {p.rating.toFixed(1)}
                            <span aria-hidden="true"> ★</span>
                            <span className="sr-only"> out of 5</span>
                          </span>
                        ) : (
                          "No rating"
                        )}
                        {p.ratings !== null && <span> ({p.ratings.toLocaleString()})</span>}
                        {p.open !== null && <span className={`ml-2 font-semibold ${p.open ? "text-ink" : "text-alert"}`}>{p.open ? "Open now" : "Closed now"}</span>}
                      </p>
                      {p.url && (
                        <a className="inline-flex min-h-11 items-center font-semibold text-sign underline underline-offset-2" href={p.url} target="_blank" rel="noopener noreferrer">
                          Open in Maps
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="pt-2 text-sm text-ink-soft">Ratings and hours come from Google Maps.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
