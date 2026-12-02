"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { RouteOption } from "@/lib/navitime";

export type MapStop = { id: string; name: string; lat: number; lng: number; order: number };
/** A looked-up route between two consecutive stops, with the option the user is viewing. */
export type MapRoute = { fromId: string; toId: string; route: RouteOption };

const MODE_COLOUR: Record<string, string> = {
  walk: "#78716c",
  local_train: "#2563eb",
  rapid_train: "#2563eb",
  express_train: "#7c3aed",
  superexpress_train: "#dc2626",
  sleeper_ultraexpress: "#7c3aed",
  ordinary_bus: "#16a34a",
  highway_bus: "#16a34a",
  ship: "#0891b2",
  plane: "#0891b2",
};
const colourFor = (mode: string) => MODE_COLOUR[mode] ?? "#0f766e";

export const MODE_LEGEND = [
  { label: "Walk", colour: MODE_COLOUR.walk },
  { label: "Train / subway", colour: MODE_COLOUR.local_train },
  { label: "Express / Shinkansen", colour: MODE_COLOUR.superexpress_train },
  { label: "Bus", colour: MODE_COLOUR.ordinary_bus },
];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function MapView({ stops, routes, activeStopId }: { stops: MapStop[]; routes: MapRoute[]; activeStopId?: string | null }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      if (!map.current) {
        map.current = L.map(el.current, { scrollWheelZoom: false }).setView([33.59, 130.42], 11);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
      const m = map.current;
      const g = layer.current!;
      g.clearLayers();
      const bounds: [number, number][] = [];

      // Plain dashed lines between stops that have no looked-up route yet.
      const routed = new Set(routes.map((r) => `${r.fromId}>${r.toId}`));
      for (let i = 1; i < stops.length; i++) {
        const a = stops[i - 1], b = stops[i];
        if (routed.has(`${a.id}>${b.id}`)) continue;
        L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: "#a8a29e", weight: 3, dashArray: "6 8", opacity: 0.9 }).addTo(g);
      }

      // Looked-up routes: one coloured segment per leg, following the stations the API returned.
      for (const { route } of routes) {
        for (const leg of route.legs) {
          if (!leg.fromCoord || !leg.toCoord) continue;
          const line = L.polyline(
            [[leg.fromCoord.lat, leg.fromCoord.lng], [leg.toCoord.lat, leg.toCoord.lng]],
            { color: colourFor(leg.mode), weight: leg.mode === "walk" ? 4 : 6, opacity: 0.9, dashArray: leg.mode === "walk" ? "2 8" : undefined, lineCap: "round" },
          ).addTo(g);
          line.bindTooltip(`${esc(leg.mode.replace(/_/g, " "))}${leg.lineName && leg.mode !== "walk" ? ` · ${esc(leg.lineName)}` : ""}${leg.minutes ? ` · ${leg.minutes} min` : ""}`, { sticky: true });
          bounds.push([leg.fromCoord.lat, leg.fromCoord.lng], [leg.toCoord.lat, leg.toCoord.lng]);
        }
      }

      for (const s of stops) {
        const active = s.id === activeStopId;
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:30px;height:30px;border-radius:9999px;background:${active ? "#be123c" : "#1c1917"};color:#fff;font:600 13px system-ui;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)">${s.order}</div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });
        L.marker([s.lat, s.lng], { icon, title: s.name, zIndexOffset: active ? 1000 : 0 }).bindPopup(`<strong>${esc(s.name)}</strong>`).addTo(g);
        bounds.push([s.lat, s.lng]);
      }

      if (bounds.length) m.fitBounds(bounds, { padding: [32, 32], maxZoom: 15 });
      setTimeout(() => m.invalidateSize(), 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [stops, routes, activeStopId]);

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
      layer.current = null;
    },
    [],
  );

  return (
    <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      <div ref={el} className="h-[22rem] w-full lg:h-[32rem]" role="region" aria-label="Map of this day's stops and routes" />
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-stone-200 px-3 py-2 text-xs text-stone-600">
        {routes.length === 0 && <span>Dashed grey lines are straight-line links. Check a route to draw the real journey.</span>}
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
