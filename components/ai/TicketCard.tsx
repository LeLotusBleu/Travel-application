import type { BookingItem } from "@/lib/ai/schemas";
import { dayLabel, fmtDate, fmtTime, nightsBetween, type AiDay } from "./format";
import { Icon, type IconName } from "./icons";

const KIND: Record<BookingItem["type"], { label: string; icon: IconName }> = {
  flight: { label: "Flight", icon: "plane" },
  hotel: { label: "Hotel stay", icon: "bed" },
  train: { label: "Train", icon: "train" },
  bus: { label: "Bus", icon: "bus" },
  ferry: { label: "Ferry", icon: "ship" },
  car: { label: "Car", icon: "car" },
  restaurant: { label: "Reservation", icon: "utensils" },
  activity: { label: "Activity", icon: "ticket" },
  other: { label: "Booking", icon: "ticket" },
};

const TRANSPORT = new Set<BookingItem["type"]>(["flight", "train", "bus", "ferry", "car"]);

/** A booking read from a document, drawn as a ticket you can tick to add. */
export function TicketCard({ item, day, dayIndex, checked, onToggle }: { item: BookingItem; day: AiDay | undefined; dayIndex: number; checked: boolean; onToggle: (v: boolean) => void }) {
  const kind = KIND[item.type];
  const transport = TRANSPORT.has(item.type) && item.destinationName;
  const nights = item.type === "hotel" ? nightsBetween(item.startLocal, item.endLocal) : null;

  return (
    <label className="rise-in relative block cursor-pointer overflow-hidden rounded-xl border border-rule bg-panel transition-colors has-[:checked]:border-sign has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sign">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onToggle(e.target.checked)} />

      <div className="flex items-center justify-between gap-3 bg-ink px-4 py-2.5 text-white">
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <Icon name={kind.icon} className="size-5" />
          {kind.label}
          {item.type === "hotel" && nights ? <span className="font-normal text-white/75">· {nights} night{nights === 1 ? "" : "s"}</span> : null}
        </span>
        <span aria-hidden="true" className={`inline-flex size-7 items-center justify-center rounded-full border-2 ${checked ? "border-white bg-sign text-white" : "border-white/50 text-transparent"}`}>
          <Icon name="check" className="size-4" />
        </span>
      </div>

      <div className="grid gap-4 p-4 sm:p-5">
        {transport ? (
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
            <Endpoint name={item.placeName} time={fmtTime(item.startLocal)} date={fmtDate(item.startLocal)} />
            <Icon name="arrow" className="mb-3 size-6 text-ink-soft" />
            <Endpoint name={item.destinationName!} time={fmtTime(item.endLocal)} date={fmtDate(item.endLocal)} align="right" />
          </div>
        ) : item.type === "hotel" ? (
          <>
            <div>
              <p className="text-xl font-semibold tracking-tight text-balance">{item.placeName}</p>
              {item.address && <p className="mt-0.5 text-sm text-ink-soft text-pretty">{item.address}</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Endpoint label="Check-in" time={fmtTime(item.startLocal)} date={fmtDate(item.startLocal)} timePrefix="from" />
              <Endpoint label="Check-out" time={fmtTime(item.endLocal)} date={fmtDate(item.endLocal)} timePrefix="by" align="right" />
            </div>
          </>
        ) : (
          <div>
            <p className="text-xl font-semibold tracking-tight text-balance">{item.title}</p>
            <p className="mt-0.5 text-base text-ink-soft">
              {item.placeName}
              {item.address ? ` · ${item.address}` : ""}
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {fmtTime(item.startLocal) ?? "Time not shown"} <span className="text-base font-normal text-ink-soft">{fmtDate(item.startLocal)}</span>
            </p>
          </div>
        )}
        {item.details && <p className="text-sm text-ink-soft text-pretty">{item.details}</p>}
      </div>

      {/* tear-off stub */}
      <div className="relative border-t border-dashed border-rule px-4 py-3 sm:px-5">
        <span aria-hidden="true" className="absolute -top-2.5 -left-2.5 size-5 rounded-full border border-rule bg-ground" />
        <span aria-hidden="true" className="absolute -top-2.5 -right-2.5 size-5 rounded-full border border-rule bg-ground" />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div>
            <p className="text-sm text-ink-soft">Booking ref</p>
            <p className="font-mono text-lg font-semibold tracking-wider">{item.confirmationCode ?? "Not shown"}</p>
          </div>
          {item.priceAmount != null && (
            <div className="text-right">
              <p className="text-sm text-ink-soft">Total</p>
              <p className="text-lg font-semibold tabular-nums">
                {item.priceCurrency} {item.priceAmount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          )}
        </div>
        <p className={`mt-2 inline-flex items-center gap-1.5 text-sm font-semibold ${day ? "text-sign" : "text-alert"}`}>
          <Icon name={day ? "pin" : "x"} className="size-4" />
          {day ? `Goes on ${dayLabel(day, dayIndex)}` : "Date is outside this trip: saved as a place only"}
        </p>
      </div>
    </label>
  );
}

function Endpoint({ name, label, time, date, align = "left", timePrefix }: { name?: string; label?: string; time: string | null; date: string | null; align?: "left" | "right"; timePrefix?: string }) {
  return (
    <div className={align === "right" ? "text-right" : ""}>
      {(label || name) && <p className={label ? "text-sm font-semibold text-ink-soft" : "text-base font-semibold text-balance"}>{label ?? name}</p>}
      <p className="text-3xl font-semibold tracking-tight tabular-nums">
        {timePrefix && time ? <span className="mr-1 text-base font-normal text-ink-soft">{timePrefix}</span> : null}
        {time ?? <span className="text-base font-normal text-ink-soft">time not shown</span>}
      </p>
      <p className="text-sm text-ink-soft tabular-nums">{date ?? "date not shown"}</p>
    </div>
  );
}
