"use client";

import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps } from "../MapView";

/** A still map of the place, used when Google has no photo for it. Not interactive: the Directions link is the action. */
export function MiniMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadGoogleMaps();
        const { Map } = (await google.maps.importLibrary("maps")) as google.maps.MapsLibrary;
        const { AdvancedMarkerElement } = (await google.maps.importLibrary("marker")) as google.maps.MarkerLibrary;
        if (cancelled || !ref.current) return;
        const map = new Map(ref.current, {
          center: { lat, lng },
          zoom: 16,
          mapId: process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || "DEMO_MAP_ID",
          disableDefaultUI: true,
          gestureHandling: "none",
          clickableIcons: false,
          keyboardShortcuts: false,
        });
        new AdvancedMarkerElement({ map, position: { lat, lng }, title: label });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lat, lng, label]);

  if (failed) return null;
  return <div ref={ref} role="img" aria-label={`Map showing ${label}`} className="absolute inset-0 size-full" />;
}
