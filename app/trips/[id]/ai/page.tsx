import { notFound } from "next/navigation";
import { AiAssistant, type AiDay } from "@/components/AiAssistant";
import { SmartAddHero } from "@/components/SmartAddHero";
import { requireUser } from "@/lib/auth";

type StopRow = { day_id: string; position: number; place: { id: string; name: string; kind: string; lat: number | null; lng: number | null } };

export default async function AiPage({ params }: PageProps<"/trips/[id]/ai">) {
  const { id } = await params;
  const { supabase } = await requireUser();

  const [tripRes, daysRes, stopsRes] = await Promise.all([
    supabase.from("trips").select("id, timezone, base_currency, fx").eq("id", id).maybeSingle(),
    supabase.from("days").select("id, date, title, city").eq("trip_id", id).order("date"),
    supabase.from("stops").select("day_id, position, place:places(id, name, kind, lat, lng)").eq("trip_id", id).order("position"),
  ]);
  if (!tripRes.data) notFound();
  const failed = [daysRes, stopsRes].find((r) => r.error);
  if (failed?.error) return <p role="alert" className="text-red-600">Could not load the trip: {failed.error.message}</p>;

  const byDay = new Map<string, StopRow["place"][]>();
  for (const s of (stopsRes.data ?? []) as unknown as StopRow[]) byDay.set(s.day_id, [...(byDay.get(s.day_id) ?? []), s.place]);
  const days: AiDay[] = (daysRes.data ?? []).map((d) => ({ id: d.id, date: d.date, title: d.title, city: d.city, places: byDay.get(d.id) ?? [] }));

  const f = tripRes.data.fx;
  const fx = f && typeof f.rate === "number" ? { from: String(f.from), to: String(f.to), rate: f.rate } : null;

  return (
    <div className="grid gap-5">
      <SmartAddHero />
      <AiAssistant tripId={id} timezone={tripRes.data.timezone} baseCurrency={tripRes.data.base_currency} fx={fx} days={days} />
    </div>
  );
}
