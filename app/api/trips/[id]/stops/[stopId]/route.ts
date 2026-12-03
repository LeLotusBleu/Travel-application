import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser, badRequest } from "@/lib/auth";
import { zonedToIso } from "@/lib/ai/booking";

export const runtime = "nodejs";

const patchSchema = z.object({
  move: z.enum(["up", "down"]).optional(),
  /** Local time in the trip's zone ("YYYY-MM-DDTHH:mm"), or null to clear. */
  plannedStart: z.string().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/stops/[stopId]">) {
  const { id: tripId, stopId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { supabase } = auth;

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid stop update");
  const b = parsed.data;

  const { data: stop } = await supabase.from("stops").select("id, day_id, position").eq("id", stopId).eq("trip_id", tripId).maybeSingle();
  if (!stop) return badRequest("Stop not found", 404);

  if (b.move) {
    // Renumber the whole day so positions stay unique and gap-free, then swap.
    const { data: siblings } = await supabase.from("stops").select("id").eq("day_id", stop.day_id).order("position").order("id");
    const ids = (siblings ?? []).map((s) => s.id);
    const i = ids.indexOf(stopId);
    const j = b.move === "up" ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < ids.length) {
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    for (let p = 0; p < ids.length; p++) {
      const { error } = await supabase.from("stops").update({ position: p }).eq("id", ids[p]).eq("trip_id", tripId);
      if (error) return badRequest(error.message, 403);
    }
  }

  const update: Record<string, unknown> = {};
  if (b.plannedStart !== undefined) {
    if (b.plannedStart === null || b.plannedStart === "") update.planned_start = null;
    else {
      // Interpret the typed time in the trip's own zone (not always Japan).
      const { data: trip } = await supabase.from("trips").select("timezone").eq("id", tripId).maybeSingle();
      const iso = zonedToIso(b.plannedStart, trip?.timezone ?? "Asia/Tokyo");
      if (!iso) return badRequest("Time must look like 2027-03-15T10:00");
      update.planned_start = iso;
    }
  }
  if (b.note !== undefined) update.note = b.note;
  if (Object.keys(update).length) {
    const { error } = await supabase.from("stops").update(update).eq("id", stopId).eq("trip_id", tripId);
    if (error) return badRequest(error.message, 403);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/trips/[id]/stops/[stopId]">) {
  const { id: tripId, stopId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { error } = await auth.supabase.from("stops").delete().eq("id", stopId).eq("trip_id", tripId);
  if (error) return badRequest(error.message, 403);
  return NextResponse.json({ ok: true });
}
