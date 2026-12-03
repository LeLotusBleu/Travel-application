import { type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";
import { buildImportPayload, ImportError, parseItinerary } from "@/lib/import";
import { aiMock, AiError, chatJsonStream, type ChatPart } from "@/lib/ai/opencode";
import { DEMO_PINS, DEMO_PLAN } from "@/lib/ai/demo-plan";
import { geocodePlace, mapLimit } from "@/lib/ai/geocode";
import { ndjsonResponse } from "@/lib/ai/stream";
import { JAPAN_ONLY } from "@/lib/japan";
import { planPlaceSchema, planToItinerary, tripPlanSchema, type TripPlan } from "@/lib/ai/trip-from-image";
import { buildDraftPrompt, buildReadPrompt, cleanDescription, MAX_IMAGE_BYTES } from "@/lib/ai/trip-prompt";

export const runtime = "nodejs";
export const maxDuration = 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Builds a trip with AI. The form carries `text` (a description: the model DRAFTS a plan), `image` (a picture of
 * an existing plan: the model READS it), or both (the picture is context for the description).
 */
export async function POST(request: NextRequest) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;

  const form = await request.formData().catch(() => null);
  const rawText = form?.get("text");
  const image = form?.get("image");
  const hasText = typeof rawText === "string" && rawText.trim() !== "";
  const hasImage = image instanceof File && image.size > 0;
  if (!hasText && !hasImage) return badRequest("Describe your trip or choose a screenshot of the itinerary.");

  let text: string | null = null;
  if (hasText) {
    const c = cleanDescription(rawText);
    if (c.error !== null) return badRequest(c.error, c.error.includes("too long") ? 413 : 400);
    text = c.text;
  }
  if (hasImage) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(image.type)) return badRequest("Images only (JPEG, PNG, WebP or GIF). For a PDF, screenshot it first.", 415);
    if (image.size > MAX_IMAGE_BYTES) return badRequest("Image is too large (limit 4 MB).", 413);
  }
  const baseCurrency = /^[A-Za-z]{3}$/.test(String(form?.get("baseCurrency") ?? "")) ? String(form?.get("baseCurrency")).toUpperCase() : "SGD";

  // Text means we draft a plan; a picture alone means we read one.
  const drafting = text !== null;
  const source = drafting ? "text" : "image";
  const parts: ChatPart[] = [];
  if (hasImage) parts.push({ type: "image_url", image_url: { url: `data:${image.type};base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}` } });
  parts.push({ type: "text", text: drafting ? `Trip description from the traveller:\n${text}${hasImage ? "\n\n(A picture is attached for extra context.)" : ""}` : "Turn this travel plan into a trip." });
  const today = new Date().toISOString().slice(0, 10);

  return ndjsonResponse(
    async (send) => {
      send({ t: "stage", id: "read" });
      let plan: TripPlan | null;
      if (aiMock()) {
        for (const p of DEMO_PLAN.places) {
          await sleep(450);
          send({ t: "item", data: p });
        }
        plan = DEMO_PLAN;
      } else {
        send({ t: "stage", id: "ai" });
        plan = await chatJsonStream({
          messages: [
            { role: "system", content: drafting ? buildDraftPrompt(today) : buildReadPrompt() },
            { role: "user", content: parts },
          ],
          schema: tripPlanSchema,
          itemSchema: planPlaceSchema,
          arrayKey: "places",
          name: "trip_plan",
          // Drafting is long structured output; deliberate reasoning would blow the 60 s budget.
          effort: drafting ? "none" : undefined,
          handlers: {
            onItem: (data) => send({ t: "item", data }),
            onProgress: (chars, thinking) => send({ t: "progress", chars, thinking }),
          },
        });
      }
      if (!plan || plan.days.length === 0) {
        throw new AiError(drafting ? "We could not draft a trip from that. Add where you want to go and for how long, then try again." : "That does not look like a travel plan with days in it. Try a clearer screenshot of the itinerary.");
      }

      // Routes come from NAVITIME, which only covers Japan; refuse a plan for anywhere else before creating anything.
      if (plan.timezone !== "Asia/Tokyo") throw new AiError(`That trip looks like it is outside Japan (${plan.timezone}). ${JAPAN_ONLY}`);

      send({ t: "stage", id: "create" });
      let payload;
      try {
        payload = buildImportPayload(parseItinerary(planToItinerary(plan, baseCurrency, source)));
      } catch (e) {
        if (e instanceof ImportError) throw new AiError(`The plan could not be turned into a trip. ${e.message}`);
        throw e;
      }
      const { data, error } = await auth.supabase.rpc("import_trip", { p_payload: payload });
      if (error) throw new AiError(`Could not create the trip: ${error.message}`);
      const tripId = String(data);

      // ---- drop a pin on each place, best effort: a miss just leaves "no pin yet"
      send({ t: "stage", id: "pin" });
      const cityOf = new Map<string, string>();
      for (const d of plan.days) for (const st of d.stops) if (d.city && !cityOf.has(st.ref)) cityOf.set(st.ref, d.city);
      const cityByName = new Map(plan.places.map((p) => [p.name, cityOf.get(p.key) ?? null]));
      const { data: rows } = await auth.supabase.from("places").select("id, name, address").eq("trip_id", tripId).eq("needs_geocoding", true);
      await mapLimit(rows ?? [], 5, async (row) => {
        if (aiMock()) await sleep(120);
        const pin = aiMock() ? (DEMO_PINS[row.name] ? { ...DEMO_PINS[row.name], address: null } : null) : await geocodePlace(row.name, cityByName.get(row.name) ?? null, row.address);
        if (!pin) return;
        await auth.supabase.from("places").update({ lat: pin.lat, lng: pin.lng, address: row.address ?? pin.address, needs_geocoding: false, coords_approx: false }).eq("id", row.id).eq("trip_id", tripId);
      });

      send({ t: "meta", origin: null, video: null, ...{ tripId } });
      send({ t: "done", summary: plan.summary });
    },
    (e) => (e instanceof AiError ? e.message : drafting ? "Something went wrong drafting that trip." : "Something went wrong reading that image."),
  );
}
