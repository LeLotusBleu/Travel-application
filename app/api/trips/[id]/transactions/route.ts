import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser, badRequest } from "@/lib/auth";
import { convertToBaseCents, fromCents, splitAmount, toCents } from "@/lib/money";

export const runtime = "nodejs";

const CATEGORIES = ["food", "shopping", "transport", "accommodation", "activity", "flights", "other"] as const;

const bodySchema = z.object({
  kind: z.enum(["expense", "settlement"]).default("expense"),
  description: z.string().trim().min(1).max(200),
  category: z.enum(CATEGORIES).default("other"),
  amount: z.number().positive().max(10_000_000),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "must be a 3-letter currency code such as JPY"),
  /** 1 unit of `currency` in the trip's base currency. Optional if it matches the trip's stored rate. */
  fxRate: z.number().positive().optional(),
  placeId: z.uuid().nullable().optional(),
  paidBy: z.uuid(),
  incurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  split: z.object({
    mode: z.enum(["equal", "shares"]),
    members: z.array(z.object({ memberId: z.uuid(), weight: z.number().positive().optional() })).min(1).max(20),
  }),
});

export async function POST(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/transactions">) {
  const { id: tripId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { supabase } = auth;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid transaction: " + parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "));
  const b = parsed.data;

  const { data: trip } = await supabase.from("trips").select("id, base_currency, fx, timezone").eq("id", tripId).maybeSingle();
  if (!trip) return badRequest("Trip not found", 404);

  // ---- an expense belongs to a place that is in the itinerary; it is dated to that place's day
  let incurredOn = b.incurredOn;
  if (b.kind === "expense") {
    if (!b.placeId) return badRequest("Choose the place this was spent at.", 422);
    const { data: stops } = await supabase.from("stops").select("day_id").eq("trip_id", tripId).eq("place_id", b.placeId);
    if (!stops || stops.length === 0) return badRequest("That place isn't in the itinerary. Add it to a day first.", 422);
    if (!incurredOn) {
      const { data: days } = await supabase.from("days").select("date").eq("trip_id", tripId).in("id", stops.map((s) => s.day_id)).order("date");
      const dates = (days ?? []).map((d) => d.date as string);
      const today = new Date().toLocaleDateString("en-CA", { timeZone: trip.timezone ?? "UTC" });
      incurredOn = dates.includes(today) ? today : dates[0];
    }
  }

  // ---- currency -> base currency
  let rate: number;
  if (b.currency === trip.base_currency) rate = 1;
  else if (b.fxRate) rate = b.fxRate;
  else if (trip.fx?.from === b.currency && trip.fx?.to === trip.base_currency && trip.fx?.rate > 0) rate = trip.fx.rate;
  else return badRequest(`Enter an exchange rate: 1 ${b.currency} = ? ${trip.base_currency}`, 422);

  const amountCents = toCents(b.amount);
  const baseCents = convertToBaseCents(fromCents(amountCents), rate);
  if (baseCents <= 0) return badRequest("Amount is too small after conversion", 422);

  // ---- who owes what
  if (b.kind === "settlement" && (b.split.members.length !== 1 || b.split.members[0].memberId === b.paidBy)) {
    return badRequest("A settlement is a payment from one traveler to a different traveler.", 422);
  }
  if (b.split.mode === "shares" && b.split.members.some((m) => m.weight === undefined)) {
    return badRequest("Give every person an amount when splitting by custom amounts.", 422);
  }
  let shares;
  try {
    shares = splitAmount(baseCents, b.split.members.map((m) => ({ memberId: m.memberId, weight: b.split.mode === "shares" ? m.weight : 1 })));
  } catch (e) {
    return badRequest(e instanceof Error ? e.message : "Could not split the amount", 422);
  }

  const { data, error } = await supabase.rpc("add_transaction", {
    p_trip: tripId,
    p_place: b.placeId ?? null,
    p_kind: b.kind,
    p_description: b.description,
    p_category: b.category,
    p_amount: fromCents(amountCents),
    p_currency: b.currency,
    p_fx_rate: rate,
    p_amount_base: fromCents(baseCents),
    p_paid_by: b.paidBy,
    p_incurred_on: incurredOn ?? new Date().toISOString().slice(0, 10),
    p_splits: shares.map((s) => ({ member_id: s.memberId, share: fromCents(s.shareCents) })),
  });
  if (error) return badRequest(error.message, error.code === "42501" ? 403 : 422);
  return NextResponse.json({ id: data, amountBase: fromCents(baseCents), splits: shares }, { status: 201 });
}
