const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m: m - 1, d, t: Date.UTC(y, m - 1, d) };
}

/** "28 Feb – 8 Mar 2027", or "2–8 Mar 2027" within one month, with the year only where it changes. */
export function formatTripRange(startIso: string, endIso: string) {
  const s = parts(startIso);
  const e = parts(endIso);
  if (s.y === e.y && s.m === e.m) return s.d === e.d ? `${s.d} ${MONTHS[s.m]} ${s.y}` : `${s.d}–${e.d} ${MONTHS[s.m]} ${s.y}`;
  if (s.y === e.y) return `${s.d} ${MONTHS[s.m]} – ${e.d} ${MONTHS[e.m]} ${e.y}`;
  return `${s.d} ${MONTHS[s.m]} ${s.y} – ${e.d} ${MONTHS[e.m]} ${e.y}`;
}

/** Inclusive number of days, e.g. "9 days". */
export function tripLength(startIso: string, endIso: string) {
  const n = Math.round((parts(endIso).t - parts(startIso).t) / 86_400_000) + 1;
  return `${n} ${n === 1 ? "day" : "days"}`;
}
