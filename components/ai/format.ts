export type AiDay = { id: string; date: string; title: string | null; city: string | null; places: { id: string; name: string; kind: string; lat: number | null; lng: number | null }[] };

const fmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "2027-02-03" -> "Wed 3 Feb". Dates are plain calendar dates, so no time-zone shift. */
export function fmtDate(ymd: string | null | undefined): string | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return null;
  return fmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));
}

/** "2027-02-03T08:35" -> "08:35"; date-only values have no time. */
export const fmtTime = (local: string | null | undefined) => (local && local.length >= 16 ? local.slice(11, 16) : null);

export function nightsBetween(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const n = Math.round((Date.parse(`${b.slice(0, 10)}T00:00:00Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const dayLabel = (d: AiDay, i: number) => `Day ${i + 1} · ${fmtDate(d.date)}${d.city ? ` · ${d.city}` : ""}`;

export function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
