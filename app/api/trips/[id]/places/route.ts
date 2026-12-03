import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser, badRequest } from "@/lib/auth";
import { geocodePlace } from "@/lib/ai/geocode";
import { inJapan, JAPAN_ONLY } from "@/lib/japan";

export const runtime = "nodejs";

const bodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  nameJa: z.string().trim().max(200).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  kind: z.enum(["site", "restaurant", "hotel", "hub"]).default("site"),
  category: z.string().trim().max(60).optional(),
  address: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1000).optional(),
  durationMin: z.number().int().min(0).max(24 * 60).optional(),
  /** If set, also append the new place to this day's itinerary. */
  dayId: z.uuid().optional(),
});

export async function POST(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/places">) {
  const { id: tripId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { supabase } = auth;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid place: " + parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "));
  const b = parsed.data;
  if ((b.lat === null) !== (b.lng === null)) return badRequest("Give both latitude and longitude, or neither.");
  if (b.kind !== "hub" && b.lat !== null && b.lng !== null && !inJapan(b.lat, b.lng)) return badRequest(`Those coordinates are outside Japan. ${JAPAN_ONLY}`, 422);
  let city: string | null = null;
  if (b.dayId) {
    const { data: day } = await supabase.from("days").select("id, city").eq("id", b.dayId).eq("trip_id", tripId).maybeSingle();
    if (!day) return badRequest("That day does not belong to this trip", 404);
    city = day.city;
  }

  // No coordinates given (e.g. a scanned booking): look a pin up so the place can be mapped and routed.
  let { lat, lng } = b;
  let address = b.address ?? null;
  if (lat === null && lng === null && b.kind !== "hub") {
    const pin = await geocodePlace(b.name, city, address);
    if (pin) {
      lat = pin.lat;
      lng = pin.lng;
      address = address ?? pin.address;
    }
  }

  const { data: place, error } = await supabase
    .from("places")
    .insert({
      trip_id: tripId,
      kind: b.kind,
      name: b.name,
      name_ja: b.nameJa || null,
      category: b.category ?? null,
      address,
      lat,
      lng,
      needs_geocoding: lat === null,
      duration_min: b.durationMin ?? null,
      notes: b.notes ?? null,
    })
    .select("id")
    .single();
  if (error || !place) return badRequest(error?.message ?? "Could not add the place", 403);

  if (b.dayId) {
    const { data: last } = await supabase.from("stops").select("position").eq("day_id", b.dayId).eq("trip_id", tripId).order("position", { ascending: false }).limit(1);
    const { error: stopError } = await supabase.from("stops").insert({ trip_id: tripId, day_id: b.dayId, place_id: place.id, position: (last?.[0]?.position ?? -1) + 1 });
    if (stopError) return badRequest(stopError.message, 403);
  }
  return NextResponse.json({ id: place.id }, { status: 201 });
}
