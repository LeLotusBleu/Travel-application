import { type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";
import { aiMock, AiError, chatJsonStream, type ChatPart } from "@/lib/ai/opencode";
import { normalizeBookingType } from "@/lib/ai/booking";
import { bookingItemSchema, bookingResultSchema, type BookingItem } from "@/lib/ai/schemas";
import { ndjsonResponse } from "@/lib/ai/stream";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 4_000_000;
const MAX_TEXT = 12_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MOCK: BookingItem[] = [
  { type: "flight", title: "Flight SQ 802 to Guangzhou", placeName: "Singapore Changi (SIN)", destinationName: "Guangzhou Baiyun (CAN)", address: null, startLocal: "2027-03-14T08:35", endLocal: "2027-03-14T12:20", confirmationCode: "X7K2LM", details: "SQ802, seat 24A", priceAmount: 412.5, priceCurrency: "SGD" },
  { type: "hotel", title: "Hotel check-in", placeName: "Sample Hotel Guangzhou", destinationName: null, address: "1 Zhujiang New Town, Tianhe, Guangzhou", startLocal: "2027-03-14T15:00", endLocal: "2027-03-17T12:00", confirmationCode: "HB-99231", details: "2 guests, 3 nights", priceAmount: null, priceCurrency: null },
];

export async function POST(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/ai/booking">) {
  const { id: tripId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;

  // RLS: only members can read the trip. This also stops outsiders spending the AI key.
  const { data: trip } = await auth.supabase.from("trips").select("id, timezone, start_date, end_date").eq("id", tripId).maybeSingle();
  if (!trip) return badRequest("Trip not found", 404);

  const form = await request.formData().catch(() => null);
  if (!form) return badRequest("Send the booking as form data.");
  const image = form.get("image");
  const text = String(form.get("text") ?? "").trim().slice(0, MAX_TEXT);
  if (!(image instanceof File) && !text) return badRequest("Add a screenshot/photo of the booking or paste its text.");

  const parts: ChatPart[] = [];
  if (image instanceof File) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(image.type)) return badRequest("Images only (JPEG, PNG, WebP or GIF). For a PDF, send a screenshot of it.", 415);
    if (image.size > MAX_IMAGE_BYTES) return badRequest("Image is too large (limit 4 MB).", 413);
    const b64 = Buffer.from(await image.arrayBuffer()).toString("base64");
    parts.push({ type: "image_url", image_url: { url: `data:${image.type};base64,${b64}` } });
  }
  parts.push({ type: "text", text: `Extract every booking from this travel document${text ? " (pasted text below)" : ""}.\n${text ? `\n---\n${text}\n---\n` : ""}` });

  return ndjsonResponse(
    async (send) => {
      send({ t: "stage", id: "read" });
      if (aiMock()) {
        for (const item of MOCK) {
          await sleep(700);
          send({ t: "item", data: normalizeBookingType(item) });
        }
        send({ t: "done" });
        return;
      }
      send({ t: "stage", id: "ai" });
      await chatJsonStream({
        messages: [
          {
            role: "system",
            content: [
              "You read travel confirmations (flights, hotels, trains, tours, restaurant bookings) and return JSON only.",
              `The trip runs ${trip.start_date ?? "?"} to ${trip.end_date ?? "?"} in time zone ${trip.timezone}.`,
              "Rules: copy values exactly as printed; never invent codes, times or prices. Use null when something is not shown.",
              "type guide: flight/train/bus/ferry/car only for a journey with a departure and an arrival place. activity = tickets and passes for an attraction, theme park, museum, tour, show or experience (e.g. a 1-Day Passport for a theme park is an activity, never a train). hotel = lodging. restaurant = a table booking. other = anything else. If unsure, use activity or other, not a transport type.",
              "For an activity, placeName is the venue (e.g. Tokyo Disneyland) and destinationName is null; startLocal is the admission or session date.",
              "Dates/times are local to the place, as YYYY-MM-DDTHH:mm; use just YYYY-MM-DD when no time is printed, and null when no date is printed.",
              "For flights/trains put the departure airport/station in placeName and the arrival in destinationName. For hotels, startLocal is check-in, endLocal is check-out and destinationName is null. One item per booking leg.",
              'Reply as {"items":[{type,title,placeName,destinationName,address,startLocal,endLocal,confirmationCode,details,priceAmount,priceCurrency}]}. If the document is not a booking, reply {"items":[]}.',
            ].join("\n"),
          },
          { role: "user", content: parts },
        ],
        schema: bookingResultSchema,
        itemSchema: bookingItemSchema,
        arrayKey: "items",
        name: "booking_items",
        handlers: {
          onItem: (data) => send({ t: "item", data: normalizeBookingType(data) }),
          onProgress: (chars, thinking) => send({ t: "progress", chars, thinking }),
        },
      });
      send({ t: "done" });
    },
    (e) => (e instanceof AiError ? e.message : "Something went wrong reading that booking."),
  );
}
