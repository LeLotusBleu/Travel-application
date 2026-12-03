/** Shown while the trip list loads, so navigation responds instantly. */
export default function TripsLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading your trips">
      <div className="h-8 w-40 rounded-lg bg-rule motion-safe:animate-pulse" />
      <ul className="space-y-3">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-center gap-4 rounded-2xl border border-rule bg-panel p-3 sm:gap-5 sm:p-4">
            <div className="size-20 shrink-0 rounded-xl bg-rule motion-safe:animate-pulse" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-2/3 rounded bg-rule motion-safe:animate-pulse" />
              <div className="h-4 w-1/3 rounded bg-rule motion-safe:animate-pulse" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
