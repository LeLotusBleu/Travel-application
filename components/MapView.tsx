"use client";

import { useEffect, useRef, useState } from "react";
import type { RouteOption } from "@/lib/navitime";

export type MapStop = { id: string; name: string; lat: number; lng: number; order: number };
/** A looked-up route between two consecutive stops, with the option the user is viewing. */
export type MapRoute = { fromId: string; toId: string; route: RouteOption };

const MODE_COLOUR: Record<string, string> = {
  walk: "#78716c",
  local_train: "#2563eb",
  rapid_train: "#2563eb",
  express_train: "#dc2626",
  ultraexpress_train: "#dc2626",
  superexpress_train: "#dc2626",
  sleeper_ultraexpress: "#dc2626",
  ordinary_bus: "#16a34a",
  highway_bus: "#16a34a",
  ship: "#0891b2",
  plane: "#0891b2",
};
export const colourFor = (mode: string) => MODE_COLOUR[mode] ?? "#0f766e";

export const MODE_LEGEND = [
  { label: "Walk", colour: MODE_COLOUR.walk },
  { label: "Train / tram / subway", colour: MODE_COLOUR.local_train },
  { label: "Express / Shinkansen", colour: MODE_COLOUR.superexpress_train },
  { label: "Bus", colour: MODE_COLOUR.ordinary_bus },
];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
// Advanced markers need a map ID; Google's DEMO_MAP_ID works for development.
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || "DEMO_MAP_ID";

let loader: Promise<void> | null = null;
/** Loads the Maps JavaScript API once, in the browser only. */
export function loadGoogleMaps(): Promise<void> {
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    // The API object can exist before it has finished initialising, so wait until importLibrary is callable.
    const ready = () => typeof window.google?.maps?.importLibrary === "function";
    const waitReady = () => {
      const started = Date.now();
      const tick = () => {
        if (ready()) return resolve();
        if (Date.now() - started > 15000) {
          loader = null;
          return reject(new Error("Google Maps failed to load"));
        }
        setTimeout(tick, 50);
      };
      tick();
    };
    if (ready() || document.querySelector('script[src^="https://maps.googleapis.com/maps/api/js"]')) return waitReady();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(API_KEY ?? "")}&v=weekly&loading=async`;
    s.async = true;
    s.onload = waitReady;
    s.onerror = () => {
      loader = null;
      reject(new Error("Google Maps failed to load"));
    };
    document.head.appendChild(s);
  });
  return loader;
}

export function MapView({ stops, routes, activeStopId, mapClassName = "h-[22rem] lg:h-[32rem]" }: { stops: MapStop[]; routes: MapRoute[]; activeStopId?: string | null; mapClassName?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const overlays = useRef<{ remove(): void }[]>([]);
  const info = useRef<google.maps.InfoWindow | null>(null);
  const [error, setError] = useState<string | null>(API_KEY ? null : "Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to show the map.");

  useEffect(() => {
    if (!API_KEY) return;
    let cancelled = false;
    (async () => {
      try {
        await loadGoogleMaps();
        const { Map, Polyline, InfoWindow } = (await google.maps.importLibrary("maps")) as google.maps.MapsLibrary;
        const { AdvancedMarkerElement } = (await google.maps.importLibrary("marker")) as google.maps.MarkerLibrary;
        if (cancelled || !el.current) return;
        if (!map.current) {
          map.current = new Map(el.current, {
            center: { lat: 33.59, lng: 130.42 },
            zoom: 11,
            mapId: MAP_ID,
            gestureHandling: "cooperative",
            streetViewControl: false,
            mapTypeControl: false,
          });
          info.current = new InfoWindow();
        }
        const m = map.current;
        overlays.current.forEach((o) => o.remove());
        overlays.current = [];
        const bounds = new google.maps.LatLngBounds();

        const line = (path: google.maps.LatLngLiteral[], colour: string, weight: number, dotted: boolean, zIndex: number) => {
          const pl = new Polyline({
            map: m,
            path,
            strokeColor: colour,
            zIndex,
            strokeOpacity: dotted ? 0 : 0.9,
            strokeWeight: weight,
            icons: dotted
              ? [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, strokeColor: colour, scale: weight > 3 ? 3 : 2 }, offset: "0", repeat: "10px" }]
              : undefined,
          });
          overlays.current.push({ remove: () => pl.setMap(null) });
          return pl;
        };

        // Plain dashed lines between stops that have no looked-up route yet.
        const routed = new Set(routes.map((r) => `${r.fromId}>${r.toId}`));
        for (let i = 1; i < stops.length; i++) {
          const a = stops[i - 1], b = stops[i];
          if (routed.has(`${a.id}>${b.id}`)) continue;
          line([{ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }], "#a8a29e", 3, true, 1);
        }

        // Looked-up routes: one coloured segment per leg, following the stations the API returned.
        for (const { route } of routes) {
          for (const leg of route.legs) {
            if (!leg.fromCoord || !leg.toCoord) continue;
            const path = [{ lat: leg.fromCoord.lat, lng: leg.fromCoord.lng }, { lat: leg.toCoord.lat, lng: leg.toCoord.lng }];
            const pl = line(path, colourFor(leg.mode), leg.mode === "walk" ? 4 : 6, leg.mode === "walk", 2);
            const label = `${esc(leg.mode.replace(/_/g, " "))}${leg.lineName && leg.mode !== "walk" ? ` · ${esc(leg.lineName)}` : ""}${leg.minutes ? ` · ${leg.minutes} min` : ""}`;
            pl.addListener("mouseover", (e: google.maps.PolyMouseEvent) => {
              info.current?.setContent(label);
              info.current?.setPosition(e.latLng);
              info.current?.open({ map: m });
            });
            pl.addListener("mouseout", () => info.current?.close());
            path.forEach((p) => bounds.extend(p));
          }
        }

        for (const s of stops) {
          const active = s.id === activeStopId;
          const pin = document.createElement("div");
          pin.style.cssText = `width:30px;height:30px;border-radius:9999px;background:${active ? "#be123c" : "#1c1917"};color:#fff;font:600 13px system-ui;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)`;
          pin.textContent = String(s.order);
          const marker = new AdvancedMarkerElement({ map: m, position: { lat: s.lat, lng: s.lng }, content: pin, title: s.name, zIndex: active ? 1000 : 10 });
          marker.addListener("gmp-click", () => {
            info.current?.setContent(`<strong>${esc(s.name)}</strong>`);
            info.current?.open({ map: m, anchor: marker });
          });
          overlays.current.push({ remove: () => { marker.map = null; } });
          bounds.extend({ lat: s.lat, lng: s.lng });
        }

        if (!bounds.isEmpty()) {
          m.fitBounds(bounds, 40);
          google.maps.event.addListenerOnce(m, "idle", () => {
            if ((m.getZoom() ?? 0) > 15) m.setZoom(15);
          });
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Map failed to load");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [stops, routes, activeStopId]);

  return (
    <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      {error ? (
        <div className={`flex w-full items-center justify-center p-6 text-sm text-ink-soft ${mapClassName}`}>{error}</div>
      ) : (
        <div ref={el} className={`w-full ${mapClassName}`} role="region" aria-label="Map of this day's stops and routes" />
      )}
      <div className={`flex-wrap gap-x-4 gap-y-1 border-t border-stone-200 px-3 py-2 text-xs text-stone-600 ${routes.length === 0 && stops.length <= 1 ? "hidden" : "flex"}`}>
        {routes.length === 0 && stops.length > 1 && <span>Dashed grey lines are straight-line links. Check a route to draw the real journey.</span>}
        {routes.length > 0 &&
          MODE_LEGEND.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-5 rounded" style={{ background: l.colour }} />
              {l.label}
            </span>
          ))}
      </div>
    </div>
  );
}
