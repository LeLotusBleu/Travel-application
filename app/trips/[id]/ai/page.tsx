import { notFound } from "next/navigation";
import { AiAssistant, type AiDay } from "@/components/AiAssistant";
import { SmartAddHero } from "@/components/SmartAddHero";
import { requireUser } from "@/lib/auth";

type StopRow = { day_id: string; position: number; place: { id: string; name: string; kind: string; lat: number | null; lng: number | null } };

export default async function AiPage({ params }: PageProps<"/trips/[id]/ai">) {
  const { id } = await params;
  const { supabase } = await requireUser();

  const { data: trip, error } = await supabase
    .from("trips")
    .select("id, timezone, base_currency, fx, days(id, date, title, city), stops(day_id, position, place:places(id, name, kind, lat, lng))")
    .eq("id", id)
    .order("date", { referencedTable: "days" })
    .order("position", { referencedTable: "stops" })
    .maybeSingle();
  if (error) return <p role="alert" className="text-red-600">Could not load the trip: {error.message}</p>;
  if (!trip) notFound();

  const byDay = new Map<string, StopRow["place"][]>();
  for (const s of trip.stops as unknown as StopRow[]) byDay.set(s.day_id, [...(byDay.get(s.day_id) ?? []), s.place]);
  const days: AiDay[] = trip.days.map((d) => ({ id: d.id, date: d.date, title: d.title, city: d.city, places: byDay.get(d.id) ?? [] }));

  const f = trip.fx;
  const fx = f && typeof f.rate === "number" ? { from: String(f.from), to: String(f.to), rate: f.rate } : null;

  return (
    <div className="grid gap-5">
      <SmartAddHero />
      <AiAssistant tripId={id} timezone={trip.timezone} baseCurrency={trip.base_currency} fx={fx} days={days} />
    </div>
  );
}
