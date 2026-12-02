"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/money";
import type { MemberView } from "./types";

export type FinanceData = {
  tripId: string;
  baseCurrency: string;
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
  places: { id: string; name: string }[];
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

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-semibold">Transactions</h2>
        {data.transactions.length === 0 && <p className="text-sm text-stone-600">Nothing recorded yet.</p>}
        <ul className="divide-y divide-stone-100">
          {data.transactions.map((t) => (
            <li key={t.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
              <div>
                <div className="font-medium">
                  {t.description} {t.kind === "settlement" && <span className="rounded bg-stone-100 px-1.5 text-xs">settlement</span>}
                </div>
                <div className="text-stone-600">
                  {t.date} · {t.category}
                  {t.place ? ` · ${t.place}` : ""} · paid by {name(t.paidBy)}
                  {t.splits.length > 0 && ` · split: ${t.splits.map((s) => `${name(s.memberId)} ${money(s.shareBase)}`).join(", ")}`}
                </div>
              </div>
              <div className="text-right">
                <div className="font-medium">{money(t.amountBase)}</div>
                {t.currency !== data.baseCurrency && <div className="text-xs text-stone-500">{formatMoney(t.amount, t.currency)}</div>}
                <button className={`${btn} mt-1`} onClick={() => confirm(`Delete "${t.description}"?`) && act(send("DELETE", `/api/trips/${data.tripId}/transactions/${t.id}`))}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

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
  const [mode, setMode] = useState<"equal" | "shares">("equal");
  const [among, setAmong] = useState<string[]>(data.members.map((m) => m.id));
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const cur = currency.toUpperCase();
  const needsRate = cur !== data.baseCurrency && cur !== data.fx?.from;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!description.trim()) return setMsg("Add a short description.");
    if (!(n > 0)) return setMsg("Enter an amount greater than zero.");
    if (needsRate && !(Number(fxRate) > 0)) return setMsg(`Enter the exchange rate: 1 ${cur} = ? ${data.baseCurrency}`);
    let members: { memberId: string; weight?: number }[];
    if (mode === "equal") {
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
      placeId: placeId || null, paidBy, split: { mode, members },
    }));
    if (ok) { setDescription(""); setAmount(""); setCustom({}); }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-stone-200 bg-white p-4 text-sm shadow-sm">
      <h2 className="mb-3 font-semibold">Add a transaction</h2>
      <div className="flex flex-wrap items-end gap-2">
        <label>What<br /><input className={input} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <label>Category<br /><select className={input} value={category} onChange={(e) => setCategory(e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Amount<br /><input className={`${input} w-28`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label>Currency<br /><input className={`${input} w-20 uppercase`} maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} /></label>
        {needsRate && <label>1 {cur} = ? {data.baseCurrency}<br /><input className={`${input} w-28`} inputMode="decimal" value={fxRate} onChange={(e) => setFxRate(e.target.value)} /></label>}
        <label>Place (optional)<br />
          <select className={input} value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
            <option value="">–</option>
            {data.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Paid by<br /><select className={input} value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>{data.members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
      </div>
      <div className="mt-3 space-y-2">
        <div className="flex gap-4">
          <label className="flex items-center gap-1"><input type="radio" checked={mode === "equal"} onChange={() => setMode("equal")} /> Split equally</label>
          <label className="flex items-center gap-1"><input type="radio" checked={mode === "shares"} onChange={() => setMode("shares")} /> Custom amounts</label>
        </div>
        {mode === "equal" ? (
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
