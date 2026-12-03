import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser, badRequest } from "@/lib/auth";
import { inJapan, JAPAN_ONLY } from "@/lib/japan";

export const runtime = "nodejs";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  nameJa: z.string().trim().max(200).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

/** Edit a place, mainly to add coordinates to places that were imported without them. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/places/[placeId]">) {
  const { id: tripId, placeId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid place update");
  const b = parsed.data;
  if ((b.lat === undefined) !== (b.lng === undefined)) return badRequest("Send latitude and longitude together.");
  if (b.lat !== undefined && (b.lat === null) !== (b.lng === null)) return badRequest("Give both latitude and longitude, or neither.");

  if (typeof b.lat === "number" && typeof b.lng === "number" && !inJapan(b.lat, b.lng)) {
    const { data: existing } = await auth.supabase.from("places").select("kind").eq("id", placeId).eq("trip_id", tripId).maybeSingle();
    if (existing?.kind !== "hub") return badRequest(`Those coordinates are outside Japan. ${JAPAN_ONLY}`, 422);
  }

  const update: Record<string, unknown> = {};
  if (b.name !== undefined) update.name = b.name;
  if (b.nameJa !== undefined) update.name_ja = b.nameJa || null;
  if (b.notes !== undefined) update.notes = b.notes;
  if (b.lat !== undefined) {
    update.lat = b.lat;
    update.lng = b.lng;
    update.coords_approx = false;
    update.needs_geocoding = b.lat === null;
  }
  if (Object.keys(update).length === 0) return badRequest("Nothing to update");

  const { data, error } = await auth.supabase.from("places").update(update).eq("id", placeId).eq("trip_id", tripId).select("id").maybeSingle();
  if (error) return badRequest(error.message, 403);
  if (!data) return badRequest("Place not found", 404);
  return NextResponse.json({ ok: true });
}
