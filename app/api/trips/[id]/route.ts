import { NextResponse, type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";

export const runtime = "nodejs";

/**
 * Delete a trip and, through the database's cascades, its days, stops, places, budget and transactions.
 * Only the owner can: the RLS policy matches no row for anyone else, which we report as 403.
 */
export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/trips/[id]">) {
  const { id } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;

  const { data, error } = await auth.supabase.from("trips").delete().eq("id", id).select("id");
  if (error) return badRequest(`Could not delete the trip: ${error.message}`, 500);
  if (!data || data.length === 0) return badRequest("Only the person who created this trip can delete it.", 403);
  return NextResponse.json({ ok: true });
}
