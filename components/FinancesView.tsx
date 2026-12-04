"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/money";
import type { ReceiptItem } from "@/lib/ai/schemas";
import { shrink } from "./AiAssistant";
import { useAiRun } from "./ai/useAiRun";
import type { MemberView } from "./types";

export type FinanceData = {
  tripId: string;
  baseCurrency: string;
  tripStart: string;
  tripEnd: string;
  timezone: string;
  fx: { from: string; to: string; rate: number } | null;
  isOwner: boolean;
  members: MemberView[];
  balances: { memberId: string; paid: number; owed: number; net: number }[];
  transfers: { from: string; to: string; amount: number }[];
  transactions: {
    id: string;
    kind: string;
    description: string;
    category: string;
    amount: number;
    currency: string;
    amountBase: number;
    paidBy: string;
    date: string;
    place: string | null;
    splits: { memberId: string; shareBase: number }[];
  }[];
  budget: { id: string; label: string; category: string; amountBase: number | null; estimated: boolean }[];
  /** Places that are in the itinerary, in itinerary order, with the day of their first stop. */
  places: { id: string; name: string; day: number }[];
};

const input = "rounded border border-stone-300 px-2 py-1 text-sm";
const btn = "rounded border border-stone-300 px-2 py-1 text-xs hover:bg-stone-100 disabled:opacity-40";
const CATS = ["food", "shopping", "activity", "transport", "accommodation", "flights", "other"];

async function send(method: string, url: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, error: (data as { error?: string }).error };
}

export function FinancesView({ data }: { data: FinanceData }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const name = (id: string) => data.members.find((m) => m.id === id)?.label ?? "Unknown";
  const money = (n: number) => formatMoney(n, data.baseCurrency);

  async function act(p: Promise<{ ok: boolean; status: number; error?: string }>) {
    const r = await p;
    if (!r.ok) setError(r.error ?? `Request failed (${r.status})`);
    else {
      setError(null);
      router.refresh();
    }
    return r.ok;
  }

  // Planned vs actual, by category (settlements are not spending).
  const spendByCat = new Map<string, number>();
  for (const t of data.transactions) if (t.kind === "expense") spendByCat.set(t.category, (spendByCat.get(t.category) ?? 0) + t.amountBase);
  const plannedByCat = new Map<string, number>();
  for (const b of data.budget) if (b.amountBase !== null) plannedByCat.set(b.category, (plannedByCat.get(b.category) ?? 0) + b.amountBase);
  const unknownPlanned = data.budget.filter((b) => b.amountBase === null);
  const cats = [...new Set([...spendByCat.keys(), ...plannedByCat.keys()])].sort();

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-semibold">Who owes whom</h2>
        {data.transfers.length === 0 ? (
          <p className="text-sm text-stone-600">Everyone is settled up.</p>
        ) : (
          <ul className="space-y-2">
            {data.transfers.map((t, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded bg-stone-50 p-2">
                <span>
                  <strong>{name(t.from)}</strong> owes <strong>{name(t.to)}</strong> {money(t.amount)}
                </span>
                <button
                  className={btn}
                  onClick={() =>
                    confirm(`Record that ${name(t.from)} paid ${name(t.to)} ${money(t.amount)}?`) &&
                    act(send("POST", `/api/trips/${data.tripId}/transactions`, {
                      kind: "settlement",
                      description: `Settle up: ${name(t.from)} → ${name(t.to)}`,
                      category: "other",
                      amount: t.amount,
                      currency: data.baseCurrency,
                      paidBy: t.from,
                      split: { mode: "equal", members: [{ memberId: t.to }] },
                    }))
                  }
                >
                  Mark as paid
                </button>
              </li>
            ))}
          </ul>
        )}
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="text-left text-stone-500">
              <th className="py-1 font-normal">Traveler</th>
              <th className="py-1 text-right font-normal">Paid</th>
              <th className="py-1 text-right font-normal">Share of costs</th>
              <th className="py-1 text-right font-normal">Balance</th>
            </tr>
          </thead>
          <tbody>
            {data.balances.map((b) => (
              <tr key={b.memberId} className="border-t border-stone-100">
                <td className="py-1">{name(b.memberId)}</td>
                <td className="py-1 text-right">{money(b.paid)}</td>
                <td className="py-1 text-right">{money(b.owed)}</td>
                <td className={`py-1 text-right ${b.net < 0 ? "text-red-600" : b.net > 0 ? "text-emerald-700" : ""}`}>
                  {b.net > 0 ? "is owed " : b.net < 0 ? "owes " : ""}
                  {money(Math.abs(b.net))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <AddTransaction data={data} act={act} />

      <TransactionsByDay data={data} name={name} money={money} act={act} />

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-semibold">Budget vs spent</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-stone-500">
              <th className="py-1 font-normal">Category</th>
              <th className="py-1 text-right font-normal">Planned</th>
              <th className="py-1 text-right font-normal">Spent</th>
            </tr>
          </thead>
          <tbody>
            {cats.map((c) => (
              <tr key={c} className="border-t border-stone-100">
                <td className="py-1">{c}</td>
                <td className="py-1 text-right">{plannedByCat.has(c) ? money(plannedByCat.get(c)!) : "–"}</td>
                <td className="py-1 text-right">{money(spendByCat.get(c) ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {unknownPlanned.length > 0 && <p className="mt-2 text-xs text-stone-500">No planned amount yet for: {unknownPlanned.map((b) => b.label).join("; ")}.</p>}
      </section>

      <MembersPanel data={data} act={act} />
    </div>
  );
}

function AddTransaction({ data, act }: { data: FinanceData; act: (p: Promise<{ ok: boolean; status: number; error?: string }>) => Promise<boolean> }) {
  const me = data.members.find((m) => m.isMe)?.id ?? data.members[0]?.id ?? "";
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("food");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(data.fx?.from ?? data.baseCurrency);
  const [fxRate, setFxRate] = useState("");
  const [paidBy, setPaidBy] = useState(me);
  const [placeId, setPlaceId] = useState("");
  // Default to "just me"; splitting with others is a deliberate choice. (An account not yet linked to a traveller can't be "me".)
  const [mode, setMode] = useState<"me" | "equal" | "shares">(me ? "me" : "equal");
  const [among, setAmong] = useState<string[]>(data.members.map((m) => m.id));
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const cur = currency.toUpperCase();
  const needsRate = cur !== data.baseCurrency && cur !== data.fx?.from;

  // Scan a receipt: the photo is read by AI and only prefills the form; the traveller still picks the place and adds it.
  const cameraRef = useRef<HTMLInputElement>(null);
  const scan = useAiRun<ReceiptItem>((item) => {
    if (item.merchant) setDescription(item.merchant);
    if (CATS.includes(item.category)) setCategory(item.category);
    if (item.amount !== null && item.amount > 0) setAmount(String(item.amount));
    if (item.currency) setCurrency(item.currency.toUpperCase());
    setMsg(item.amount === null ? "Couldn't read a total from that receipt. Enter the amount yourself." : null);
  });
  const scanning = scan.state.phase === "running";

  async function scanReceipt(file: File | undefined) {
    if (!file) return;
    try {
      const body = new FormData();
      body.append("image", await shrink(file));
      setMsg(null);
      await scan.start(`/api/trips/${data.tripId}/ai/receipt`, body);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not process that photo.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!description.trim()) return setMsg("Add a short description.");
    if (!(n > 0)) return setMsg("Enter an amount greater than zero.");
    if (!placeId) return setMsg("Choose the place this was spent at.");
    if (needsRate && !(Number(fxRate) > 0)) return setMsg(`Enter the exchange rate: 1 ${cur} = ? ${data.baseCurrency}`);
    let members: { memberId: string; weight?: number }[];
    if (mode === "me") {
      members = [{ memberId: me }];
    } else if (mode === "equal") {
      if (among.length === 0) return setMsg("Pick at least one person to split between.");
      members = among.map((memberId) => ({ memberId }));
    } else {
      members = data.members.filter((m) => Number(custom[m.id]) > 0).map((m) => ({ memberId: m.id, weight: Number(custom[m.id]) }));
      if (members.length === 0) return setMsg("Enter how much each person owes.");
      const sum = members.reduce((s, m) => s + (m.weight ?? 0), 0);
      if (Math.abs(sum - n) > 0.005) return setMsg(`Custom amounts add up to ${sum.toFixed(2)} but the total is ${n.toFixed(2)}.`);
    }
    setMsg(null);
    const ok = await act(send("POST", `/api/trips/${data.tripId}/transactions`, {
      description: description.trim(), category, amount: n, currency: cur, fxRate: needsRate ? Number(fxRate) : undefined,
      placeId, paidBy, split: { mode: mode === "shares" ? "shares" : "equal", members },
    }));
    if (ok) { setDescription(""); setAmount(""); setCustom({}); }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-stone-200 bg-white p-4 text-sm shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Add a transaction</h2>
        <button type="button" className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 px-3 text-sm font-semibold hover:bg-stone-100 disabled:opacity-40" disabled={scanning} onClick={() => cameraRef.current?.click()}>
          {scanning ? "Reading receipt…" : "Scan receipt"}
        </button>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Receipt photo" onChange={(e) => { void scanReceipt(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {scan.state.phase === "error" && <p role="alert" className="mb-2 text-red-600">{scan.state.error}</p>}
      {scan.state.phase === "done" && scan.state.items.length === 0 && <p role="alert" className="mb-2 text-red-600">That doesn&apos;t look like a receipt. Try a clearer photo.</p>}
      {scan.state.phase === "done" && scan.state.items.length > 0 && <p role="status" className="mb-2 text-emerald-700">Filled in from your receipt. Check it, choose the place, then Add.</p>}
      <div className="flex flex-wrap items-end gap-2">
        <label>What<br /><input className={input} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <label>Category<br /><select className={input} value={category} onChange={(e) => setCategory(e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Amount<br /><input className={`${input} w-28`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label>Currency<br /><input className={`${input} w-20 uppercase`} maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} /></label>
        {needsRate && <label>1 {cur} = ? {data.baseCurrency}<br /><input className={`${input} w-28`} inputMode="decimal" value={fxRate} onChange={(e) => setFxRate(e.target.value)} /></label>}
        <label className="w-full sm:w-auto sm:max-w-sm">Place<br />
          <select className={`${input} w-full`} value={placeId} required onChange={(e) => setPlaceId(e.target.value)}>
            <option value="">Choose a place…</option>
            {[...new Set(data.places.map((p) => p.day))].map((day) => (
              <optgroup key={day} label={`Day ${day}`}>
                {data.places.filter((p) => p.day === day).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label>Paid by<br /><select className={input} value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>{data.members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
      </div>
      <div className="mt-3 space-y-2">
        <div className="flex gap-4">
          {me && <label className="flex items-center gap-1"><input type="radio" checked={mode === "me"} onChange={() => setMode("me")} /> Just me</label>}
          <label className="flex items-center gap-1"><input type="radio" checked={mode === "equal"} onChange={() => setMode("equal")} /> Split equally</label>
          <label className="flex items-center gap-1"><input type="radio" checked={mode === "shares"} onChange={() => setMode("shares")} /> Custom amounts</label>
        </div>
        {mode === "me" ? null : mode === "equal" ? (
          <div className="flex flex-wrap gap-3">
            {data.members.map((m) => (
              <label key={m.id} className="flex items-center gap-1">
                <input type="checkbox" checked={among.includes(m.id)} onChange={(e) => setAmong(e.target.checked ? [...among, m.id] : among.filter((x) => x !== m.id))} />
                {m.label}
              </label>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            {data.members.map((m) => (
              <label key={m.id}>{m.label} owes ({cur})<br /><input className={`${input} w-28`} inputMode="decimal" value={custom[m.id] ?? ""} onChange={(e) => setCustom({ ...custom, [m.id]: e.target.value })} /></label>
            ))}
          </div>
        )}
        <button className="rounded bg-stone-900 px-3 py-1.5 text-white">Add</button>
        {msg && <p role="alert" className="text-red-600">{msg}</p>}
      </div>
    </form>
  );
}

function MembersPanel({ data, act }: { data: FinanceData; act: (p: Promise<{ ok: boolean; status: number; error?: string }>) => Promise<boolean> }) {
  const [emails, setEmails] = useState<Record<string, string>>({});
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 text-sm shadow-sm">
      <h2 className="mb-2 font-semibold">Travelers</h2>
      <ul className="space-y-2">
        {data.members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-2">
            <span>{m.label}{m.isMe ? " (you)" : ""}</span>
            {m.linked ? (
              <span className="rounded bg-emerald-100 px-1.5 text-xs">account linked</span>
            ) : data.isOwner ? (
              <>
                <input className={input} placeholder="their account email" value={emails[m.id] ?? ""} onChange={(e) => setEmails({ ...emails, [m.id]: e.target.value })} />
                <button className={btn} onClick={() => act(send("POST", `/api/trips/${data.tripId}/members/link`, { memberId: m.id, email: emails[m.id] ?? "" }))}>Link account</button>
              </>
            ) : (
              <span className="text-stone-500">not linked to an account yet</span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-stone-500">They need to sign up first. Once linked, they can sign in and see this trip.</p>
    </section>
  );
}

// ------------------------------------------------------------ transactions by day
type Tx = FinanceData["transactions"][number];
type Act = (p: Promise<{ ok: boolean; status: number; error?: string }>) => Promise<boolean>;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function utc(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function shortDate(iso: string) {
  const d = utc(iso);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
function dayRange(start: string, end: string) {
  const out: string[] = [];
  for (let t = utc(start).getTime(), last = utc(end).getTime(); t <= last && out.length < 60; t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** "Split equally between 2", "For Jack", or the individual shares when they differ. */
function splitText(t: Tx, name: (id: string) => string, money: (n: number) => string) {
  if (t.splits.length === 0) return null;
  if (t.splits.length === 1) return `For ${name(t.splits[0].memberId)}`;
  const first = t.splits[0].shareBase;
  if (t.splits.every((s) => Math.abs(s.shareBase - first) < 0.015)) return `Split equally between ${t.splits.length}`;
  return t.splits.map((s) => `${name(s.memberId)} ${money(s.shareBase)}`).join(" · ");
}

/** Who owes the payer for this expense, e.g. "Traveler 2 owes you ¥8,000 ($68.00)". Null when nobody else shares it. */
function owingLines(t: Tx, meId: string | undefined, baseCurrency: string, name: (id: string) => string, money: (n: number) => string): string[] {
  if (t.kind !== "expense") return [];
  const ratio = t.amountBase > 0 ? t.amount / t.amountBase : 1;
  const show = (shareBase: number) => (t.currency === baseCurrency ? money(shareBase) : `${formatMoney(shareBase * ratio, t.currency)} (${money(shareBase)})`);
  const others = t.splits.filter((s) => s.memberId !== t.paidBy && s.shareBase > 0);
  const payer = t.paidBy === meId ? "you" : name(t.paidBy);
  if (t.paidBy === meId) return others.map((s) => `${name(s.memberId)} owes you ${show(s.shareBase)}`);
  if (meId) {
    const mine = others.find((s) => s.memberId === meId);
    return mine ? [`You owe ${payer} ${show(mine.shareBase)}`] : [];
  }
  return others.map((s) => `${name(s.memberId)} owes ${payer} ${show(s.shareBase)}`);
}

function TransactionsByDay({ data, name, money, act }: { data: FinanceData; name: (id: string) => string; money: (n: number) => string; act: Act }) {
  // Only the signed-in traveller's own transactions: ones they paid, or ones they share in.
  // (If this account isn't linked to a traveller yet, there is no "mine", so everything is shown.)
  const meId = data.members.find((m) => m.isMe)?.id;
  const mine = useMemo(
    () => (meId ? data.transactions.filter((t) => t.paidBy === meId || t.splits.some((s) => s.memberId === meId)) : data.transactions),
    [data.transactions, meId],
  );

  const days = useMemo(() => {
    const trip = dayRange(data.tripStart, data.tripEnd);
    const extra = [...new Set(mine.map((t) => t.date))].filter((d) => !trip.includes(d)).sort();
    return [...trip.map((date, i) => ({ date, label: `Day ${i + 1}` })), ...extra.map((date) => ({ date, label: date < data.tripStart ? "Before trip" : "After trip" }))];
  }, [data.tripStart, data.tripEnd, mine]);

  const byDay = useMemo(() => {
    const m = new Map<string, Tx[]>();
    for (const t of mine) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return m;
  }, [mine]);

  const [picked, setPicked] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // Open on today during the trip, otherwise on the first day that has spending.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: data.timezone });
  const fallback = days.find((d) => d.date === today) ?? days.find((d) => byDay.has(d.date)) ?? days[0];
  const activeDate = picked && days.some((d) => d.date === picked) ? picked : fallback?.date;
  const activeIndex = Math.max(0, days.findIndex((d) => d.date === activeDate));
  const items = byDay.get(activeDate ?? "") ?? [];
  const spent = items.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amountBase, 0);

  function onKeyDown(e: React.KeyboardEvent) {
    const next = e.key === "ArrowRight" ? activeIndex + 1 : e.key === "ArrowLeft" ? activeIndex - 1 : e.key === "Home" ? 0 : e.key === "End" ? days.length - 1 : null;
    if (next === null || next < 0 || next >= days.length) return;
    e.preventDefault();
    setPicked(days[next].date);
    refs.current[next]?.focus();
  }

  if (days.length === 0) return null;

  return (
    <section className="rounded-xl border border-rule bg-panel pt-4 shadow-sm">
      <h2 className="px-4 text-lg font-semibold">Your transactions</h2>
      {meId && <p className="px-4 text-sm text-ink-soft">Ones you paid or share in.</p>}

      <div role="tablist" aria-label="Transactions by day" onKeyDown={onKeyDown} className="mt-3 flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {days.map((d, i) => {
          const active = d.date === activeDate;
          const total = (byDay.get(d.date) ?? []).filter((t) => t.kind === "expense").reduce((s, t) => s + t.amountBase, 0);
          return (
            <button
              key={d.date}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="tab"
              id={`tx-tab-${d.date}`}
              aria-selected={active}
              aria-controls="tx-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => {
                setPicked(d.date);
                setConfirmId(null);
              }}
              className={`min-h-14 shrink-0 rounded-xl border-2 px-3 py-1.5 text-left text-sm ${active ? "border-ink bg-ink text-white" : "border-rule bg-panel text-ink hover:border-ink-soft"}`}
            >
              <span className="block font-semibold">{d.label}</span>
              <span className={`block ${active ? "text-white/85" : "text-ink-soft"}`}>{shortDate(d.date)}</span>
              {total > 0 && <span className={`block font-semibold tabular-nums ${active ? "text-white" : "text-ink"}`}>{money(total)}</span>}
            </button>
          );
        })}
      </div>

      <div id="tx-panel" role="tabpanel" aria-labelledby={`tx-tab-${activeDate}`} className="border-t border-rule">
        <div className="flex items-baseline justify-between gap-3 px-4 py-3">
          <p className="text-base font-semibold">{shortDate(activeDate ?? data.tripStart)}</p>
          <p className="text-sm text-ink-soft">
            {items.length === 0 ? (
              "No spending"
            ) : (
              <>
                <span className="font-semibold text-ink tabular-nums">{money(spent)}</span> across {items.length} {items.length === 1 ? "item" : "items"}
              </>
            )}
          </p>
        </div>

        {items.length === 0 ? (
          <p className="px-4 pb-5 text-base text-ink-soft">Nothing recorded for this day. Add a transaction above.</p>
        ) : (
          <ul className="divide-y divide-rule border-t border-rule">
            {items.map((t) => {
              const split = splitText(t, name, money);
              const owing = owingLines(t, meId, data.baseCurrency, name, money);
              const confirming = confirmId === t.id;
              return (
                <li key={t.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 text-base font-semibold text-balance">
                      {t.description}
                      {t.kind === "settlement" && <span className="ml-2 rounded bg-ground px-1.5 py-0.5 align-middle text-sm font-medium text-ink-soft">Settlement</span>}
                    </p>
                    <p className="shrink-0 text-right text-base font-semibold tabular-nums">
                      {money(t.amountBase)}
                      {t.currency !== data.baseCurrency && <span className="block text-sm font-normal text-ink-soft">{formatMoney(t.amount, t.currency)}</span>}
                    </p>
                  </div>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    {[t.kind === "settlement" ? null : t.category.charAt(0).toUpperCase() + t.category.slice(1), t.place, `Paid by ${name(t.paidBy)}`].filter(Boolean).join(" · ")}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <div className="min-w-0 text-sm text-ink-soft">
                      <p>{split}</p>
                      {owing.map((line) => (
                        <p key={line} className="font-medium text-ink">
                          {line}
                        </p>
                      ))}
                    </div>
                    <button
                      className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold ${confirming ? "bg-alert text-white" : "text-ink-soft hover:text-ink"}`}
                      onClick={() => {
                        if (!confirming) return setConfirmId(t.id);
                        setConfirmId(null);
                        act(send("DELETE", `/api/trips/${data.tripId}/transactions/${t.id}`));
                      }}
                      onBlur={() => setConfirmId((c) => (c === t.id ? null : c))}
                      aria-label={confirming ? `Confirm delete ${t.description}` : `Delete ${t.description}`}
                    >
                      {confirming ? "Tap again to delete" : "Delete"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
