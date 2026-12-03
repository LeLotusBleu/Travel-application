import { NextResponse, type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";
import { aiMock, AiError, chatJson, type ChatPart } from "@/lib/ai/opencode";
import { bookingResultSchema, type BookingResult } from "@/lib/ai/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 4_000_000;
const MAX_TEXT = 12_000;

const MOCK: BookingResult = {
  items: [
    { type: "flight", title: "Flight SQ 802 to Guangzhou", placeName: "Singapore Changi Airport (SIN)", address: null, startLocal: "2027-03-14T08:35", endLocal: "2027-03-14T12:20", confirmationCode: "X7K2LM", details: "SQ802 SIN to CAN, seat 24A", priceAmount: 412.5, priceCurrency: "SGD" },
    { type: "hotel", title: "Hotel check-in", placeName: "Sample Hotel Guangzhou", address: "1 Zhujiang New Town, Tianhe, Guangzhou", startLocal: "2027-03-14T15:00", endLocal: "2027-03-17T12:00", confirmationCode: "HB-99231", details: "2 guests, 3 nights", priceAmount: null, priceCurrency: null },
  ],
};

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
  parts.push({
    type: "text",
    text: `Extract every booking from this travel document${text ? " (pasted text below)" : ""}.\n${text ? `\n---\n${text}\n---\n` : ""}`,
  });

  if (aiMock()) return NextResponse.json({ ...MOCK, mock: true });

  try {
    const result = await chatJson(
      [
        {
          role: "system",
          content: [
            "You read travel confirmations (flights, hotels, trains, tours, restaurant bookings) and return JSON only.",
            `The trip runs ${trip.start_date ?? "?"} to ${trip.end_date ?? "?"} in time zone ${trip.timezone}.`,
            "Rules: copy values exactly as printed; never invent codes, times or prices. Use null when something is not shown.",
            "Dates/times are local to the place, as YYYY-MM-DDTHH:mm; use just YYYY-MM-DD when no time is printed, and null when no date is printed.",
            "For flights/trains put the departure airport/station in placeName and the arrival in details. For hotels, startLocal is check-in and endLocal is check-out. One item per booking leg.",
            'Reply as {"items":[{type,title,placeName,address,startLocal,endLocal,confirmationCode,details,priceAmount,priceCurrency}]}. If the document is not a booking, reply {"items":[]}.',
          ].join("\n"),
        },
        { role: "user", content: parts },
      ],
      bookingResultSchema,
      "booking_items",
    );
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof AiError) return badRequest(e.message, e.status);
    throw e;
  }
}
