import { notFound } from "next/navigation";
import { TripTabs } from "@/components/TripTabs";
import { requireUser } from "@/lib/auth";

export default async function TripLayout({ children, params }: LayoutProps<"/trips/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: trip } = await supabase.from("trips").select("id, name, start_date, end_date").eq("id", id).maybeSingle();
  if (!trip) notFound();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{trip.name}</h1>
        <p className="text-sm text-ink-soft">
          {trip.start_date} → {trip.end_date}
        </p>
      </div>
      <TripTabs tripId={trip.id} />
      {children}
    </div>
  );
}
