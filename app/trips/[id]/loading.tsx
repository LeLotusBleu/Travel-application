/** Shown while a trip's itinerary, finances or Smart add data loads (the header and tabs stay in place). */
export default function TripSectionLoading() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-11 w-24 shrink-0 rounded-lg bg-rule motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="h-[22rem] rounded-xl border border-rule bg-panel motion-safe:animate-pulse lg:h-[32rem]" />
      <div className="h-24 rounded-xl border border-rule bg-panel motion-safe:animate-pulse" />
    </div>
  );
}
