import Link from "next/link";
import { CityTile, cityFromName } from "@/components/CityTile";
import { ImportTripForm } from "@/components/ImportTripForm";
import { TripRow } from "@/components/TripRow";
import { TripDates } from "@/components/TripDates";
import { requireUser } from "@/lib/auth";

export default async function TripsPage() {
  const { supabase, user } = await requireUser();
  const { data: trips, error } = await supabase.from("trips").select("id, name, start_date, end_date, owner_id").order("start_date", { ascending: true });

  // Who is on each trip.
  const ids = (trips ?? []).map((t) => t.id);
  const { data: members } = ids.length ? await supabase.from("trip_members").select("trip_id, label, user_id").in("trip_id", ids).order("created_at") : { data: [] };
  const byTrip = new Map<string, { label: string; me: boolean }[]>();
  for (const m of members ?? []) byTrip.set(m.trip_id, [...(byTrip.get(m.trip_id) ?? []), { label: m.label, me: m.user_id === user.id }]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Your trips</h1>
      {error && (
        <p role="alert" className="text-base font-medium text-alert">
          Could not load trips: {error.message}
        </p>
      )}
      {trips && trips.length === 0 && <p className="text-base text-ink-soft">No trips yet. Import an itinerary below to start.</p>}

      <ul className="space-y-3">
        {trips?.map((t) => {
          const people = byTrip.get(t.id) ?? [];
          const city = cityFromName(t.name);
          return (
            <li key={t.id}>
              <TripRow tripId={t.id} name={t.name} canDelete={t.owner_id === user.id}>
              <Link href={`/trips/${t.id}`} className="group flex items-center gap-4 p-3 hover:bg-ground sm:gap-5 sm:p-4">
                {city && <CityTile city={city} />}
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="block text-lg font-semibold leading-snug text-balance">{t.name}</span>
                  <TripDates start={t.start_date} end={t.end_date} />
                  {people.length > 0 && (
                    <span className="flex flex-wrap gap-1.5">
                      {people.map((p, i) => (
                        <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-ground py-0.5 pr-2.5 pl-0.5 text-sm font-medium text-ink">
                          <span aria-hidden="true" className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-bold ${p.me ? "bg-ink text-white" : "bg-rule text-ink"}`}>
                            {p.label.trim().charAt(0).toUpperCase()}
                          </span>
                          {p.label}
                          {p.me && <span className="font-normal text-ink-soft">(you)</span>}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0 text-ink-soft group-hover:text-ink" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m7.5 4.5 5.5 5.5-5.5 5.5" />
                </svg>
              </Link>
              </TripRow>
            </li>
          );
        })}
      </ul>

      <ImportTripForm />
    </div>
  );
}
