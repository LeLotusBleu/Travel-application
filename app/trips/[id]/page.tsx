import { notFound } from "next/navigation";
import { ItineraryView } from "@/components/ItineraryView";
import type { DayView, MemberView, PlaceView, TripView } from "@/components/types";
import { requireUser } from "@/lib/auth";
import { spendByPlace } from "@/lib/settlement";

type StopRow = {
  id: string;
  day_id: string;
  position: number;
  planned_start: string | null;
  fixed: boolean;
  optional: boolean;
  note: string | null;
  place: { id: string; name: string; name_ja?: string | null; kind: string; lat: number | null; lng: number | null; coords_approx: boolean; needs_geocoding: boolean };
};

export default async function ItineraryPage({ params }: PageProps<"/trips/[id]">) {
  const { id } = await params;
  const { supabase, user } = await requireUser();

  // One round trip: the trip with everything it owns nested. Each extra request costs a full trip to the database.
  const { data: t, error } = await supabase
    .from("trips")
    .select(
      "id, name, base_currency, timezone, fx, days(id, date, title, city, notes), stops(id, day_id, position, planned_start, fixed, optional, note, place:places(id, name, name_ja, kind, lat, lng, coords_approx, needs_geocoding)), places(id, name, name_ja, kind, lat, lng, coords_approx, needs_geocoding), transactions(place_id, amount_base), trip_members(id, label, user_id, created_at)",
    )
    .eq("id", id)
    .eq("transactions.kind", "expense")
    .not("transactions.place_id", "is", null)
    .order("date", { referencedTable: "days" })
    .order("position", { referencedTable: "stops" })
    .order("name", { referencedTable: "places" })
    .order("created_at", { referencedTable: "trip_members" })
    .maybeSingle();
  if (error) return <p role="alert" className="text-red-600">Could not load the itinerary: {error.message}</p>;
  if (!t) notFound();

  const trip: TripView = {
    id: t.id,
    name: t.name,
    baseCurrency: t.base_currency,
    timezone: t.timezone,
    fx: t.fx && typeof t.fx.rate === "number" ? { from: t.fx.from, to: t.fx.to, rate: t.fx.rate } : null,
  };

  const spend = spendByPlace(t.transactions.map((r) => ({ placeId: r.place_id, amountBase: Number(r.amount_base) })));
  const toPlace = (p: StopRow["place"]): PlaceView => ({ id: p.id, name: p.name, nameJa: p.name_ja ?? null, kind: p.kind, lat: p.lat, lng: p.lng, coordsApprox: p.coords_approx, needsGeocoding: p.needs_geocoding });

  const stopsByDay = new Map<string, StopRow[]>();
  for (const s of t.stops as unknown as StopRow[]) {
    const list = stopsByDay.get(s.day_id) ?? [];
    list.push(s);
    stopsByDay.set(s.day_id, list);
  }

  const days: DayView[] = t.days.map((d) => ({
    id: d.id,
    date: d.date,
    title: d.title,
    city: d.city,
    notes: d.notes,
    stops: (stopsByDay.get(d.id) ?? [])
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        id: s.id,
        position: s.position,
        plannedStart: s.planned_start,
        fixed: s.fixed,
        optional: s.optional,
        note: s.note,
        place: toPlace(s.place),
        spentBase: spend.get(s.place.id) ?? 0,
      })),
  }));

  const members: MemberView[] = t.trip_members.map((m) => ({ id: m.id, label: m.label, linked: m.user_id !== null, isMe: m.user_id === user.id }));
  const places: PlaceView[] = t.places.map((p) => ({ id: p.id, name: p.name, nameJa: p.name_ja ?? null, kind: p.kind, lat: p.lat, lng: p.lng, coordsApprox: p.coords_approx, needsGeocoding: p.needs_geocoding }));

  return <ItineraryView trip={trip} days={days} places={places} members={members} />;
}
