import { type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";
import { buildImportPayload, ImportError, parseItinerary } from "@/lib/import";
import { aiMock, AiError, chatJsonStream, type ChatPart } from "@/lib/ai/opencode";
import { ndjsonResponse } from "@/lib/ai/stream";
import { planPlaceSchema, planToItinerary, tripPlanSchema, type TripPlan } from "@/lib/ai/trip-from-image";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 4_000_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MOCK: TripPlan = {
  name: "Sample trip",
  startDate: "2027-03-14",
  endDate: "2027-03-15",
  timezone: "Asia/Tokyo",
  travelers: 2,
  summary: "Sample plan (AI_MOCK is on).",
  places: [
    { key: "p1", kind: "hotel", name: "Sample Hotel", address: null, notes: "2 nights" },
    { key: "p2", kind: "site", name: "Sensō-ji", address: "Asakusa, Tokyo", notes: null },
  ],
  days: [
    { date: "2027-03-14", title: "Arrive", city: "Tokyo", stops: [{ ref: "p1", time: "15:00", note: "Check in" }] },
    { date: "2027-03-15", title: "Asakusa", city: "Tokyo", stops: [{ ref: "p2", time: "09:00", note: null }] },
  ],
};

export async function POST(request: NextRequest) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;

  const form = await request.formData().catch(() => null);
  const image = form?.get("image");
  if (!(image instanceof File)) return badRequest("Choose a screenshot or photo of the itinerary.");
  if (!/^image\/(jpeg|png|webp|gif)$/.test(image.type)) return badRequest("Images only (JPEG, PNG, WebP or GIF). For a PDF, screenshot it first.", 415);
  if (image.size > MAX_IMAGE_BYTES) return badRequest("Image is too large (limit 4 MB).", 413);
  const baseCurrency = /^[A-Za-z]{3}$/.test(String(form?.get("baseCurrency") ?? "")) ? String(form?.get("baseCurrency")).toUpperCase() : "SGD";
  const b64 = Buffer.from(await image.arrayBuffer()).toString("base64");
  const parts: ChatPart[] = [
    { type: "image_url", image_url: { url: `data:${image.type};base64,${b64}` } },
    { type: "text", text: "Turn this travel plan into a trip." },
  ];

  return ndjsonResponse(
    async (send) => {
      send({ t: "stage", id: "read" });
      let plan: TripPlan | null;
      if (aiMock()) {
        for (const p of MOCK.places) {
          await sleep(600);
          send({ t: "item", data: p });
        }
        plan = MOCK;
      } else {
        send({ t: "stage", id: "ai" });
        plan = await chatJsonStream({
          messages: [
            {
              role: "system",
              content: [
                "You read a picture of a travel plan (a screenshot, photo or printed page) and return JSON only.",
                "Copy what is printed; never invent places, dates or times. Use null when something is not shown.",
                "name: a short trip title. startDate/endDate: YYYY-MM-DD. If the year is missing, choose the next occurrence of those dates that has the printed weekdays, otherwise the next one in the future.",
                "timezone: the IANA zone of the destination, e.g. Asia/Tokyo. travelers: how many people, 1 if not stated. summary: one or two sentences saying what the plan is.",
                "places: every hotel (kind hotel), airport/station used as a transfer point (hub), sight or activity (site) and named restaurant or food stop (restaurant). One entry each, with a short unique key (p1, p2, ...). address only if printed. notes: price, nights, opening hours or other facts printed for it.",
                "days: one per calendar day of the trip, in order. Each stop has ref (a place key), time as 24-hour HH:mm in local time or null, and a short note or null. Flights and trains that are not places go in the note of the nearest place stop. A hotel stop appears on the day of check-in.",
                'Reply as {"name","startDate","endDate","timezone","travelers","summary","places":[{key,kind,name,address,notes}],"days":[{date,title,city,stops:[{ref,time,note}]}]}. If the picture is not a travel plan, reply with places [] and days [].',
              ].join("\n"),
            },
            { role: "user", content: parts },
          ],
          schema: tripPlanSchema,
          itemSchema: planPlaceSchema,
          arrayKey: "places",
          name: "trip_plan",
          handlers: {
            onItem: (data) => send({ t: "item", data }),
            onProgress: (chars, thinking) => send({ t: "progress", chars, thinking }),
          },
        });
      }
      if (!plan || plan.days.length === 0) throw new AiError("That does not look like a travel plan with days in it. Try a clearer screenshot of the itinerary.");

      send({ t: "stage", id: "create" });
      let payload;
      try {
        payload = buildImportPayload(parseItinerary(planToItinerary(plan, baseCurrency)));
      } catch (e) {
        if (e instanceof ImportError) throw new AiError(`The plan could not be turned into a trip. ${e.message}`);
        throw e;
      }
      const { data, error } = await auth.supabase.rpc("import_trip", { p_payload: payload });
      if (error) throw new AiError(`Could not create the trip: ${error.message}`);
      send({ t: "meta", origin: null, video: null, ...{ tripId: String(data) } });
      send({ t: "done", summary: plan.summary });
    },
    (e) => (e instanceof AiError ? e.message : "Something went wrong reading that image."),
  );
}
