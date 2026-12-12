/**
 * Extra schema.org Event fields Google Search Console asks for on competition and
 * camp pages (offers.price / priceCurrency / availability / validFrom, endDate,
 * performer), built only from data we already store. Pure, so it is unit-tested.
 */
import { competitionStatus } from "@/lib/domain/matching";
import type { FeeItem } from "@/lib/competitions/fees";
import type { ScheduleItem } from "@/lib/competitions/schedule";

const IN_STOCK = "https://schema.org/InStock";
const SOLD_OUT = "https://schema.org/SoldOut";
// "เปิดรับสมัคร" / "เริ่มรับสมัคร" / "applications open": when applying becomes possible.
const OPENS_RE = /เปิดรับ|เริ่มรับสมัคร|registration opens|applications? open/i;

const isoDay = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

/** Lowest fee in baht among items with a fixed amount (0 = free); null when no amount is known. */
export function lowestFee(items: FeeItem[]): number | null {
  const amounts = items.map((i) => i.amount).filter((a): a is number => typeof a === "number");
  return amounts.length ? Math.min(...amounts) : null;
}

/** Last date in the schedule (an item's end date counts), not before the start date; else the start date. */
export function eventEndDate(startDate: string, schedule: ScheduleItem[] = [], endsOn?: string | null): string {
  const explicit = isoDay(endsOn);
  if (explicit && explicit >= startDate) return explicit;
  const dates = schedule.flatMap((s) => [isoDay(s.date), isoDay(s.end_date)]).filter((d): d is string => !!d);
  const last = dates.sort().at(-1);
  return last && last > startDate ? last : startDate;
}

/** When applications open: a "เปิดรับสมัคร" schedule row, else the day we listed it; never after the deadline. */
export function offerValidFrom(opts: { schedule?: ScheduleItem[]; createdAt?: string | null; deadline?: string | null }): string | null {
  const opens = isoDay(opts.schedule?.find((s) => OPENS_RE.test(s.label))?.date);
  const from = opens ?? isoDay(opts.createdAt);
  const deadline = isoDay(opts.deadline);
  if (from && deadline && from > deadline) return deadline;
  return from;
}

export type EventFieldsInput = {
  startDate: string;
  organizer: string;
  organizerUrl?: string | null;
  offerUrl?: string | null;
  deadline?: string | null;
  createdAt?: string | null;
  schedule?: ScheduleItem[];
  endsOn?: string | null;
  /** Fee in baht when known (0 = free), else null. */
  price: number | null;
  today?: Date;
};

/** endDate, performer and a full Offer, ready to spread into an Event object. */
export function eventFields(i: EventFieldsInput) {
  const validFrom = offerValidFrom({ schedule: i.schedule, createdAt: i.createdAt, deadline: i.deadline });
  const deadline = isoDay(i.deadline);
  const closed = competitionStatus(deadline, i.today) === "closed";
  const organizer = { "@type": "Organization", name: i.organizer, ...(i.organizerUrl ? { url: i.organizerUrl } : {}) };
  return {
    endDate: eventEndDate(i.startDate, i.schedule, i.endsOn),
    // Competitions have no performers; the organizer runs the event, which is what Google accepts here.
    performer: organizer,
    offers: {
      "@type": "Offer",
      ...(i.offerUrl ? { url: i.offerUrl } : {}),
      ...(i.price != null ? { price: i.price } : {}),
      priceCurrency: "THB",
      availability: closed ? SOLD_OUT : IN_STOCK,
      ...(validFrom ? { validFrom } : {}),
      ...(deadline ? { validThrough: deadline } : {}),
    },
  };
}
