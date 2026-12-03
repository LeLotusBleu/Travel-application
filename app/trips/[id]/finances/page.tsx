import { notFound } from "next/navigation";
import { FinancesView, type FinanceData } from "@/components/FinancesView";
import { requireUser } from "@/lib/auth";
import { fromCents } from "@/lib/money";
import { computeBalances, simplifyDebts } from "@/lib/settlement";

export default async function FinancesPage({ params }: PageProps<"/trips/[id]/finances">) {
  const { id } = await params;
  const { supabase, user } = await requireUser();

  // One round trip: the trip with its ledger, budget and itinerary nested.
  const { data: t, error } = await supabase
    .from("trips")
    .select(
      "id, owner_id, base_currency, fx, start_date, end_date, timezone, trip_members(id, label, user_id, created_at), transactions(id, kind, description, category, amount, currency, amount_base, paid_by, incurred_on, place_id, created_at), transaction_splits(transaction_id, member_id, share_base), budget_items(id, label, category, amount_base, original_amount, original_currency, estimated), places(id, name), days(id, date), stops(place_id, day_id, position)",
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "trip_members" })
    .order("incurred_on", { referencedTable: "transactions", ascending: false })
    .order("created_at", { referencedTable: "transactions", ascending: false })
    .order("date", { referencedTable: "days" })
    .maybeSingle();
  if (error) return <p role="alert" className="text-red-600">Could not load finances: {error.message}</p>;
  if (!t) notFound();

  const members = t.trip_members;
  const txs = t.transactions;
  const splitsByTx = new Map<string, { memberId: string; shareBase: number }[]>();
  for (const s of t.transaction_splits) {
    const list = splitsByTx.get(s.transaction_id) ?? [];
    list.push({ memberId: s.member_id, shareBase: Number(s.share_base) });
    splitsByTx.set(s.transaction_id, list);
  }

  // The money maths runs on the Node.js server, not in the browser.
  let balances, transfers;
  try {
    balances = computeBalances(members.map((m) => m.id), txs.map((t) => ({ id: t.id, paidBy: t.paid_by, amountBase: Number(t.amount_base), splits: splitsByTx.get(t.id) ?? [] })));
    transfers = simplifyDebts(balances);
  } catch (e) {
    return <p role="alert" className="text-red-600">The ledger is inconsistent: {e instanceof Error ? e.message : "unknown error"}</p>;
  }

  const placeName = new Map(t.places.map((p) => [p.id, p.name]));

  // Only places that are in the itinerary can be tagged on a transaction, listed in itinerary order with the day of their first stop.
  const dayOrder = new Map(t.days.map((d, i) => [d.id, { index: i + 1, date: d.date as string }]));
  const firstStop = new Map<string, { index: number; date: string; position: number }>();
  for (const s of t.stops) {
    const d = dayOrder.get(s.day_id);
    if (!d || !placeName.has(s.place_id)) continue;
    const prev = firstStop.get(s.place_id);
    if (!prev || d.index < prev.index || (d.index === prev.index && s.position < prev.position)) firstStop.set(s.place_id, { index: d.index, date: d.date, position: s.position });
  }
  const itineraryPlaces = [...firstStop.entries()]
    .sort((a, b) => a[1].index - b[1].index || a[1].position - b[1].position)
    .map(([placeId, f]) => ({ id: placeId, name: placeName.get(placeId) ?? "", day: f.index }));
  const data: FinanceData = {
    tripId: t.id,
    baseCurrency: t.base_currency,
    tripStart: t.start_date,
    tripEnd: t.end_date,
    timezone: t.timezone,
    fx: t.fx && typeof t.fx.rate === "number" ? { from: t.fx.from, to: t.fx.to, rate: t.fx.rate } : null,
    isOwner: t.owner_id === user.id,
    members: members.map((m) => ({ id: m.id, label: m.label, linked: m.user_id !== null, isMe: m.user_id === user.id })),
    balances: balances.map((b) => ({ memberId: b.memberId, paid: fromCents(b.paidCents), owed: fromCents(b.owedCents), net: fromCents(b.netCents) })),
    transfers: transfers.map((x) => ({ from: x.from, to: x.to, amount: fromCents(x.amountCents) })),
    transactions: txs.map((x) => ({
      id: x.id,
      kind: x.kind,
      description: x.description,
      category: x.category,
      amount: Number(x.amount),
      currency: x.currency,
      amountBase: Number(x.amount_base),
      paidBy: x.paid_by,
      date: x.incurred_on,
      place: x.place_id ? (placeName.get(x.place_id) ?? null) : null,
      splits: splitsByTx.get(x.id) ?? [],
    })),
    budget: t.budget_items.map((b) => ({ id: b.id, label: b.label, category: b.category, amountBase: b.amount_base === null ? null : Number(b.amount_base), estimated: b.estimated })),
    places: itineraryPlaces,
  };

  return <FinancesView data={data} />;
}
