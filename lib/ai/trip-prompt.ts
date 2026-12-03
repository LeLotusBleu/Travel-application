/** Pure helpers for the "describe a trip" / "read a picture" import: limits, dates, prompts, source note. */

export const MAX_TEXT_CHARS = 2000;
export const MAX_IMAGE_BYTES = 4_000_000;
export const DEFAULT_TRIP_DAYS = 4;
/** With no dates given, a drafted trip starts about this many weeks out. */
export const DEFAULT_LEAD_WEEKS = 5;

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Adds whole days to a YYYY-MM-DD date (UTC arithmetic, so no DST surprises). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function weekdayOf(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

/** The start date to suggest when the user gave none: five weeks from `today`, moved on to the next Friday so weekends are included. */
export function defaultStartDate(today: string): string {
  const base = addDays(today, DEFAULT_LEAD_WEEKS * 7);
  const dow = new Date(`${base}T00:00:00Z`).getUTCDay();
  return addDays(base, (5 - dow + 7) % 7);
}

/** Trims, collapses runaway whitespace and checks the length. Returns an error message when unusable. */
export function cleanDescription(raw: unknown): { text: string; error: null } | { text: null; error: string } {
  if (typeof raw !== "string") return { text: null, error: "Describe the trip you want." };
  const text = raw.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) return { text: null, error: "Describe the trip you want." };
  if (text.length > MAX_TEXT_CHARS) return { text: null, error: `That description is too long (limit ${MAX_TEXT_CHARS} characters).` };
  return { text, error: null };
}

/** The trip's source note: tells the traveller where the plan came from and that it needs checking. */
export function sourceNoteFor(source: "image" | "text", summary: string): string {
  return source === "text" ? `Drafted by AI from your description. Check places, times and dates before you travel. ${summary}`.trim() : `Created from an uploaded image. ${summary}`.trim();
}

const SHAPE = 'Reply as {"name","startDate","endDate","timezone","travelers","summary","places":[{key,kind,name,address,notes}],"days":[{date,title,city,stops:[{ref,time,note}]}]}.';

/** Prompt for reading a plan that already exists in a picture. */
export function buildReadPrompt(): string {
  return [
    "You read a picture of a travel plan (a screenshot, photo or printed page) and return JSON only.",
    "Copy what is printed; never invent places, dates or times. Use null when something is not shown.",
    "name: a short trip title. startDate/endDate: YYYY-MM-DD. If the year is missing, choose the next occurrence of those dates that has the printed weekdays, otherwise the next one in the future.",
    "timezone: the IANA zone of the destination, e.g. Asia/Tokyo. travelers: how many people, 1 if not stated. summary: one or two sentences saying what the plan is.",
    "places: every hotel (kind hotel), airport/station used as a transfer point (hub), sight or activity (site) and named restaurant or food stop (restaurant). One entry each, with a short unique key (p1, p2, ...). address only if printed. notes: price, nights, opening hours or other facts printed for it.",
    "days: one per calendar day of the trip, in order. Each stop has ref (a place key), time as 24-hour HH:mm in local time or null, and a short note or null. Flights and trains that are not places go in the note of the nearest place stop. A hotel stop appears on the day of check-in.",
    `${SHAPE} If the picture is not a travel plan, reply with places [] and days [].`,
  ].join("\n");
}

/** Prompt for DRAFTING a plan from a short description (optionally with a picture as extra context). */
export function buildDraftPrompt(today: string): string {
  const start = defaultStartDate(today);
  return [
    "You are a careful travel planner. The traveller describes the trip they want; you DRAFT a realistic day-by-day plan and return JSON only. You are drafting, not copying: nothing is printed anywhere, so you choose the places.",
    `Today is ${today} (${weekdayOf(today)}). Use dates in the future.`,
    `Dates: if the traveller gives dates or a month, use the next such occurrence in the future (weekdays must match the calendar). If they give no dates, start on ${start} (${weekdayOf(start)}), about ${DEFAULT_LEAD_WEEKS} weeks from today. Trip length comes from the text ("5 days", "a week" = 7); if it is not stated, use ${DEFAULT_TRIP_DAYS} days. endDate is the last day; days has one entry per calendar day from startDate to endDate.`,
    "name: a short trip title, e.g. \"Tokyo & Kyoto, 5 days\". timezone: the IANA zone of the destination, e.g. Asia/Tokyo. travelers: the number of people stated, 1 if not stated. summary: one or two sentences saying what you drafted (it is shown to the traveller so they can check it).",
    "Use real, well-known places that exist in the destination, with their usual English names; never invent venues. Respect the traveller's interests, pace and constraints (food, kids, budget).",
    "places: kind hotel for where they sleep (one hotel per city stay; its stop appears on the day of check-in), hub for the arrival/departure airport or main station, site for sights and activities, restaurant for a named food stop. One entry each, with a short unique key (p1, p2, ...). address: a neighbourhood or street if you are sure, otherwise null. notes: a short practical tip (opening days, booking advice) or null. NEVER invent prices, booking or confirmation numbers.",
    "days: each day has a title, the city, and 3 to 6 stops in a sensible geographic order with no backtracking across the city. Each stop has ref (a place key), time as 24-hour HH:mm in local time at the destination (realistic: sights from about 09:00, lunch around 12:00, dinner around 18:30-19:30, nothing late except dinner), and a short note or null. Do not leave a day empty. Allow time to travel between stops.",
    SHAPE,
  ].join("\n");
}
