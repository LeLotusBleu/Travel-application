import { notFound } from "next/navigation";
import { TripTabs } from "@/components/TripTabs";
import { requireUser } from "@/lib/auth";
import { formatTripRange, tripLength } from "@/lib/trip-dates";

export default async function TripLayout({ children, params }: LayoutProps<"/trips/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: trip } = await supabase.from("trips").select("id, name, start_date, end_date").eq("id", id).maybeSingle();
  if (!trip) notFound();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{trip.name}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-ink-soft">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
            <path d="M3 8.5h14M7 2.8v3.4M13 2.8v3.4" />
          </svg>
          <span className="font-medium text-ink">{formatTripRange(trip.start_date, trip.end_date)}</span>
          <span className="rounded-full border border-rule bg-panel px-2.5 py-0.5 text-sm font-semibold text-ink">{tripLength(trip.start_date, trip.end_date)}</span>
        </p>
      </div>
      <TripTabs tripId={trip.id} />
      {children}
    </div>
  );
}
