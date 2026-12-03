import { NextResponse, type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";
import { aiMock, AiError, chatJson, type ChatPart } from "@/lib/ai/opencode";
import { spotsResultSchema, type SpotsResult } from "@/lib/ai/schemas";
import { fetchThumbnail, fetchVideoMeta, type VideoMeta } from "@/lib/ai/video-source";

export const runtime = "nodejs";
export const maxDuration = 60;

type Origin = { placeId: string | null; name: string; nameLocal: string | null; address: string | null; city: string | null; lat: number | null; lng: number | null };

const MOCK: SpotsResult = {
  summary: "Mock result: a dim sum restaurant mentioned in the caption.",
  spots: [
    { name: "Sample Dim Sum House", nameLocal: "示例点心楼", kind: "restaurant", category: "Dim sum", city: "Guangzhou", recommendation: "Order the shrimp rice rolls and baked BBQ pork buns.", priceEstimate: "about CNY 70-100 per person (estimate)", bestTime: "Weekday mornings, before 10:00", howToGetThere: "About 25 min: Metro Line 3 from the hotel area, then a 6 min walk (estimate).", evidence: "Named in the caption", confidence: "medium" },
  ],
  caveats: "Mock data: set AI_MOCK=false and add your key for real analysis.",
};

export async function POST(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/ai/video">) {
  const { id: tripId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { supabase } = auth;

  const { data: trip } = await supabase.from("trips").select("id, name, timezone, base_currency").eq("id", tripId).maybeSingle();
  if (!trip) return badRequest("Trip not found", 404);

  const form = await request.formData().catch(() => null);
  if (!form) return badRequest("Send the request as form data.");
  const url = String(form.get("url") ?? "").trim();
  const caption = String(form.get("caption") ?? "").trim().slice(0, 4000);
  const dayId = String(form.get("dayId") ?? "");
  const originPlaceId = String(form.get("originPlaceId") ?? "");
  const shots = form.getAll("images").filter((f): f is File => f instanceof File).slice(0, 3);
  if (!url && !caption && shots.length === 0) return badRequest("Paste a TikTok/YouTube link, a caption, or add a screenshot.");

  // ---- where the traveller is on that day: the chosen place, else the day's hotel, else its first stop.
  let origin: Origin | null = null;
  let city: string | null = null;
  if (dayId) {
    const { data: day } = await supabase.from("days").select("id, date, city").eq("id", dayId).eq("trip_id", tripId).maybeSingle();
    if (!day) return badRequest("That day is not in this trip", 404);
    city = day.city;
    const { data: stops } = await supabase.from("stops").select("position, place:places(id, name, name_ja, address, kind, lat, lng)").eq("day_id", dayId).eq("trip_id", tripId).order("position");
    type P = { id: string; name: string; name_ja: string | null; address: string | null; kind: string; lat: number | null; lng: number | null };
    const places = ((stops ?? []) as unknown as { place: P }[]).map((s) => s.place).filter(Boolean);
    let pick = originPlaceId ? places.find((p) => p.id === originPlaceId) : undefined;
    if (originPlaceId && !pick) {
      const { data } = await supabase.from("places").select("id, name, name_ja, address, kind, lat, lng").eq("id", originPlaceId).eq("trip_id", tripId).maybeSingle();
      pick = (data as P | null) ?? undefined;
    }
    pick ??= places.find((p) => p.kind === "hotel") ?? places[0];
    if (pick) origin = { placeId: pick.id, name: pick.name, nameLocal: pick.name_ja, address: pick.address, city, lat: pick.lat, lng: pick.lng };
  }

  // ---- what the video says
  let meta: VideoMeta | null = null;
  if (url) {
    try {
      meta = await fetchVideoMeta(url);
    } catch (e) {
      if (e instanceof AiError) return badRequest(e.message, e.status);
      throw e;
    }
  }
  const parts: ChatPart[] = [];
  const thumb = meta?.thumbnail ? await fetchThumbnail(meta.thumbnail) : null;
  if (thumb) parts.push({ type: "image_url", image_url: { url: thumb } });
  for (const f of shots) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type) || f.size > 4_000_000) return badRequest("Screenshots must be JPEG/PNG/WebP/GIF under 4 MB.", 413);
    parts.push({ type: "image_url", image_url: { url: `data:${f.type};base64,${Buffer.from(await f.arrayBuffer()).toString("base64")}` } });
  }
  const evidence = [meta?.title && `Title/caption: ${meta.title}`, meta?.author && `Creator: ${meta.author}`, meta?.description && `Description: ${meta.description}`, caption && `Pasted caption: ${caption}`].filter(Boolean).join("\n");
  if (!evidence && parts.length === 0) return badRequest("Could not read anything from that link. Paste the caption or add a screenshot of the video.", 422);

  const originText = origin
    ? `${origin.name}${origin.nameLocal ? ` (${origin.nameLocal})` : ""}${origin.address ? `, ${origin.address}` : ""}${origin.city ? `, ${origin.city}` : ""}`
    : city
      ? `somewhere in ${city} (no hotel or stop set for this day)`
      : "unknown (no day selected)";
  parts.push({ type: "text", text: `Short video evidence:\n${evidence || "(no text; use the images)"}\n\nTraveller will start from: ${originText}` });

  const base = { origin, video: meta ? { source: meta.source, url: meta.url, title: meta.title, author: meta.author } : null, hadThumbnail: Boolean(thumb) };
  if (aiMock()) return NextResponse.json({ ...base, ...MOCK, mock: true });

  try {
    const result = await chatJson(
      [
        {
          role: "system",
          content: [
            "You turn a TikTok/YouTube short's caption, description and frames into concrete travel recommendations. Reply with JSON only.",
            "Only list places the evidence actually names or clearly shows (signage, captions, on-screen text). Never guess a venue from a vibe. If nothing identifiable, return an empty spots list and say why in caveats.",
            "Give names in English and, when the place is in a non-Latin-script country, in the local script too (useful for maps and taxi drivers).",
            `For each spot explain what it is and what to order/see, a rough per-person price as an explicit estimate (trip base currency is ${trip.base_currency}; prefer the local currency and say so), best time to go if known, and how to get there from the traveller's starting point: mode, line/route, rough minutes. Label travel time and prices as estimates; you have no live data.`,
            "Use transport that exists in that city (e.g. metro lines, buses, ride-hailing apps). If the starting point is unknown, say how to reach it from the city centre instead.",
            "confidence: high = the venue name is stated; medium = strongly implied; low = a guess. Keep each field short.",
            'Shape: {"summary","spots":[{name,nameLocal,kind,category,city,recommendation,priceEstimate,bestTime,howToGetThere,evidence,confidence}],"caveats"}.',
          ].join("\n"),
        },
        { role: "user", content: parts },
      ],
      spotsResultSchema,
      "video_spots",
    );
    return NextResponse.json({ ...base, ...result });
  } catch (e) {
    if (e instanceof AiError) return badRequest(e.message, e.status);
    throw e;
  }
}
