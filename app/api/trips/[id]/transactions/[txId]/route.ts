import { NextResponse, type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";

export const runtime = "nodejs";

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/trips/[id]/transactions/[txId]">) {
  const { id: tripId, txId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { data, error } = await auth.supabase.from("transactions").delete().eq("id", txId).eq("trip_id", tripId).select("id");
  if (error) return badRequest(error.message, 403);
  if (!data?.length) return badRequest("Transaction not found", 404);
  return NextResponse.json({ ok: true });
}
