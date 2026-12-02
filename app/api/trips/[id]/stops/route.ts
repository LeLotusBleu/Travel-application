import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser, badRequest } from "@/lib/auth";

export const runtime = "nodejs";

const bodySchema = z.object({
  dayId: z.uuid(),
  placeId: z.uuid(),
  plannedStart: z.string().optional(),
  note: z.string().trim().max(500).optional(),
});

/** Add an existing place to a day (appended at the end). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/stops">) {
  const { id: tripId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { supabase } = auth;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid stop");
  const b = parsed.data;

  const [{ data: day }, { data: place }] = await Promise.all([
    supabase.from("days").select("id").eq("id", b.dayId).eq("trip_id", tripId).maybeSingle(),
    supabase.from("places").select("id").eq("id", b.placeId).eq("trip_id", tripId).maybeSingle(),
  ]);
  if (!day || !place) return badRequest("Day or place not found in this trip", 404);

  const { data: last } = await supabase.from("stops").select("position").eq("day_id", b.dayId).order("position", { ascending: false }).limit(1);
  const { data, error } = await supabase
    .from("stops")
    .insert({ trip_id: tripId, day_id: b.dayId, place_id: b.placeId, position: (last?.[0]?.position ?? -1) + 1, planned_start: b.plannedStart ?? null, note: b.note ?? null })
    .select("id")
    .single();
  if (error) return badRequest(error.message, 403);
  return NextResponse.json({ id: data.id }, { status: 201 });
}
