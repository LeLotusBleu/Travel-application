import { formatTripRange, tripLength } from "@/lib/trip-dates";

/** "28 Feb – 8 Mar 2027" with a calendar icon and a "9 days" pill: the same on the trip page and the trips list. */
export function TripDates({ start, end, className = "" }: { start: string; end: string; className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-ink-soft ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
        <path d="M3 8.5h14M7 2.8v3.4M13 2.8v3.4" />
      </svg>
      <span className="font-medium text-ink">{formatTripRange(start, end)}</span>
      <span className="rounded-full border border-rule bg-panel px-2.5 py-0.5 text-sm font-semibold text-ink">{tripLength(start, end)}</span>
    </p>
  );
}
