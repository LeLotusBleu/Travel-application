import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser, badRequest } from "@/lib/auth";

export const runtime = "nodejs";

const bodySchema = z.object({ memberId: z.uuid(), email: z.string().trim().email() });

/** Owner links a registered account (by email) to a placeholder traveler such as "Traveler 2". */
export async function POST(request: NextRequest) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Enter a valid email address.");

  const { error } = await auth.supabase.rpc("link_member_by_email", { p_member: parsed.data.memberId, p_email: parsed.data.email });
  if (error) return badRequest(error.message, error.code === "42501" ? 403 : 422);
  return NextResponse.json({ ok: true });
}
