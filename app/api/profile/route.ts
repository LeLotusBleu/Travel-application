import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser, badRequest } from "@/lib/auth";

export const runtime = "nodejs";

const bodySchema = z.object({ displayName: z.string().trim().min(1, "Enter your name.").max(60, "Keep it under 60 characters.") });

/** Renames the signed-in user. Also updates their traveller label on every trip they are part of. */
export async function PATCH(request: NextRequest) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Enter your name.");

  const { data, error } = await auth.supabase.rpc("update_my_profile", { p_display_name: parsed.data.displayName });
  if (error) return badRequest(error.message, error.code === "42501" ? 403 : 422);
  return NextResponse.json({ displayName: data });
}
