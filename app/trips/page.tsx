import Link from "next/link";
import { ImportTripForm } from "@/components/ImportTripForm";
import { requireUser } from "@/lib/auth";
import { formatTripRange, tripLength } from "@/lib/trip-dates";

export default async function TripsPage() {
  const { supabase } = await requireUser();
  const { data: trips, error } = await supabase
    .from("trips")
    .select("id, name, start_date, end_date, base_currency")
    .order("start_date", { ascending: true });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Your trips</h1>
      {error && <p role="alert" className="text-red-600">Could not load trips: {error.message}</p>}
      {trips && trips.length === 0 && <p className="text-stone-600">No trips yet. Import an itinerary below to start.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {trips?.map((t) => (
          <li key={t.id}>
            <Link href={`/trips/${t.id}`} className="block rounded-xl border border-stone-200 bg-white p-4 shadow-sm hover:border-stone-400">
              <div className="font-medium">{t.name}</div>
              <div className="text-sm text-stone-600">
                {formatTripRange(t.start_date, t.end_date)} · {tripLength(t.start_date, t.end_date)} · {t.base_currency}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <ImportTripForm />
    </div>
  );
}
