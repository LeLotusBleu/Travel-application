import type { RouteOption } from "@/lib/navitime";

export type MemberView = { id: string; label: string; linked: boolean; isMe: boolean };

export type PlaceView = {
  id: string;
  name: string;
  nameJa: string | null;
  kind: string;
  lat: number | null;
  lng: number | null;
  coordsApprox: boolean;
  needsGeocoding: boolean;
};

export type StopView = {
  id: string;
  position: number;
  plannedStart: string | null; // ISO instant
  fixed: boolean;
  optional: boolean;
  note: string | null;
  place: PlaceView;
  spentBase: number;
};

export type DayView = { id: string; date: string; title: string | null; city: string | null; notes: string | null; stops: StopView[] };

export type TripView = {
  id: string;
  name: string;
  baseCurrency: string;
  timezone: string;
  fx: { from: string; to: string; rate: number } | null;
};

export type RouteResult = { routes: RouteOption[]; cached: boolean; mock?: boolean; fetchedAt: string; quota: { used: number; limit: number; remaining: number; blocked: boolean } };
