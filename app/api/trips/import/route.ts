import { NextResponse, type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";
import { buildImportPayload, ImportError, parseItinerary } from "@/lib/import";

export const runtime = "nodejs";

const MAX_BYTES = 2_000_000;

export async function POST(request: NextRequest) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;

  const text = await request.text();
  if (text.length > MAX_BYTES) return badRequest("File is too large (limit 2 MB).", 413);

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return badRequest("That file is not valid JSON.");
  }

  let payload;
  try {
    payload = buildImportPayload(parseItinerary(json));
  } catch (e) {
    if (e instanceof ImportError) return badRequest(e.message, 422);
    throw e;
  }

  const { data, error } = await auth.supabase.rpc("import_trip", { p_payload: payload });
  if (error) return badRequest(`Could not create the trip: ${error.message}`, 500);
  return NextResponse.json({ id: data }, { status: 201 });
}
