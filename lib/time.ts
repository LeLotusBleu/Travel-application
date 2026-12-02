/** Local wall-clock parts of an instant in an IANA time zone. */
function parts(iso: string, timeZone: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const o: Record<string, string> = {};
  for (const p of fmt.formatToParts(d)) o[p.type] = p.value;
  return o;
}

/** 2027-03-15T01:00:00+00:00 in Asia/Tokyo -> 2027-03-15T10:00:00 (what NAVITIME expects). */
export function toLocalIso(iso: string, timeZone: string): string | null {
  const p = parts(iso, timeZone);
  return p ? `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}` : null;
}

/** "10:00" in the given time zone, or null. */
export function toLocalHm(iso: string | null | undefined, timeZone: string): string | null {
  if (!iso) return null;
  const p = parts(iso, timeZone);
  return p ? `${p.hour}:${p.minute}` : null;
}

/** Turn "2027-03-15T10:00" typed in a form (local to the trip's zone, Japan = +09:00) into an ISO instant. */
export function localToIso(local: string, offset = "+09:00"): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(local);
  return m ? `${m[1]}T${m[2]}:${m[3]}:00${offset}` : null;
}
