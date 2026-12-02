import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser, badRequest } from "@/lib/auth";
import {
  cacheKeyFor,
  fetchRoute,
  navitimeConfig,
  NavitimeError,
  quotaState,
  summariseRoutes,
  type RouteRequest,
} from "@/lib/navitime";
import { MOCK_ROUTE_RESPONSE } from "@/lib/navitime-fixture";
import { toLocalIso } from "@/lib/time";

export const runtime = "nodejs";

const bodySchema = z.object({
  fromPlaceId: z.uuid(),
  toPlaceId: z.uuid(),
  /** ISO instant (e.g. the stop's planned_start) or a local "YYYY-MM-DDTHH:mm" string. */
  startTime: z.string().min(10),
  /** Only a real user action should set this: it spends one of the 500 monthly calls. */
  refresh: z.boolean().default(false),
});

export async function POST(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/route">) {
  const { id: tripId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { supabase } = auth;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request: " + parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; "));
  const { fromPlaceId, toPlaceId, startTime, refresh } = parsed.data;

  const { data: trip } = await supabase.from("trips").select("id, timezone").eq("id", tripId).maybeSingle();
  if (!trip) return badRequest("Trip not found", 404);

  const { data: places } = await supabase
    .from("places")
    .select("id, name, lat, lng")
    .eq("trip_id", tripId)
    .in("id", [fromPlaceId, toPlaceId]);
  const from = places?.find((p) => p.id === fromPlaceId);
  const to = places?.find((p) => p.id === toPlaceId);
  if (!from || !to) return badRequest("Both places must belong to this trip", 404);
  for (const p of [from, to]) {
    if (p.lat === null || p.lng === null) return badRequest(`"${p.name}" has no coordinates yet. Edit the place to add them, then try again.`, 422);
  }

  // Accept either an offset-bearing instant or an already-local time.
  const localStart = /[zZ]|[+-]\d{2}:?\d{2}$/.test(startTime) ? toLocalIso(startTime, trip.timezone) : startTime;
  if (!localStart) return badRequest("startTime is not a valid date-time");

  const routeReq: RouteRequest = {
    start: { lat: from.lat!, lng: from.lng! },
    goal: { lat: to.lat!, lng: to.lng! },
    startTime: localStart,
    limit: 3,
  };

  let key: string;
  try {
    key = cacheKeyFor(routeReq);
  } catch (e) {
    return badRequest(e instanceof Error ? e.message : "Bad time");
  }

  const { data: usedRaw } = await supabase.rpc("api_calls_this_month");
  const quota = quotaState(typeof usedRaw === "number" ? usedRaw : 0);

  // 1. Cache first: opening the page never costs an API call.
  if (!refresh) {
    const { data: cached } = await supabase.from("route_cache").select("response, fetched_at").eq("trip_id", tripId).eq("cache_key", key).maybeSingle();
    if (cached) {
      return NextResponse.json({ routes: summariseRoutes(cached.response), cached: true, fetchedAt: cached.fetched_at, quota });
    }
  }

  // 2. Mock mode: no quota used.
  const cfg = navitimeConfig();
  let response: unknown;
  let spentCall = false;
  if (cfg.mock) {
    response = MOCK_ROUTE_RESPONSE;
  } else {
    if (!cfg.key) return badRequest("RAPIDAPI_KEY is not configured on the server.", 503);
    if (quota.blocked) {
      return NextResponse.json(
        { error: `Monthly NAVITIME limit protection: ${quota.used} of ${quota.limit} calls used this month. Calls are paused to keep the free plan from running out.`, quota },
        { status: 429 },
      );
    }
    try {
      response = await fetchRoute(routeReq, { key: cfg.key, host: cfg.host });
      spentCall = true;
    } catch (e) {
      if (e instanceof NavitimeError) {
        // A failed attempt may still count against the provider's quota, so log it.
        await supabase.from("api_calls").insert({ trip_id: tripId, endpoint: "route_transit", status: e.status });
        return NextResponse.json({ error: e.message, quota }, { status: e.status === 429 ? 429 : 502 });
      }
      throw e;
    }
  }

  if (spentCall) await supabase.from("api_calls").insert({ trip_id: tripId, endpoint: "route_transit", status: 200 });
  // Never cache the canned mock response: it would later be served as a real "saved result" once mock mode is off.
  if (!cfg.mock) {
    await supabase.from("route_cache").upsert({ trip_id: tripId, cache_key: key, response, fetched_at: new Date().toISOString() }, { onConflict: "trip_id,cache_key" });
  }

  const after = quotaState(quota.used + (spentCall ? 1 : 0));
  return NextResponse.json({ routes: summariseRoutes(response), cached: false, mock: cfg.mock, fetchedAt: new Date().toISOString(), quota: after });
}
