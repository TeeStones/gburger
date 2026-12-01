import type { BusinessSettings } from "./types";

// Nigeria is UTC+1 all year (no daylight saving), so a fixed offset is exact.
const LAGOS_OFFSET_MS = 60 * 60 * 1000;
export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export function lagosParts(d: Date) {
  const l = new Date(d.getTime() + LAGOS_OFFSET_MS);
  return {
    y: l.getUTCFullYear(),
    m: l.getUTCMonth() + 1,
    d: l.getUTCDate(),
    dow: l.getUTCDay(),
    h: l.getUTCHours(),
    min: l.getUTCMinutes(),
  };
}

export function fromLagos(y: number, m: number, d: number, h: number, min: number): Date {
  return new Date(Date.UTC(y, m - 1, d, h, min) - LAGOS_OFFSET_MS);
}

const pad = (n: number) => String(n).padStart(2, "0");

function clock(ms: number): string {
  const p = lagosParts(new Date(ms));
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${h12}:${pad(p.min)} ${p.h >= 12 ? "PM" : "AM"}`;
}

export interface Slot {
  iso: string;
  label: string;
  key: string;
}

/** Pickup slots for today and tomorrow, within opening hours, after the preparation time. */
export function generateSlots(s: BusinessSettings, now = new Date(), max = 18): Slot[] {
  if (!s.acceptingOrders) return [];
  const stepMs = Math.max(5, s.slotIntervalMin) * 60000;
  const earliest = now.getTime() + s.prepMinutes * 60000;
  const base = lagosParts(now);
  const out: Slot[] = [];

  for (let off = 0; off <= 1 && out.length < max; off++) {
    const dayStart = fromLagos(base.y, base.m, base.d + off, 0, 0);
    const p = lagosParts(dayStart);
    const hours = s.hours[DAYS[p.dow]];
    if (!hours || hours.closed) continue;
    const [oh, om] = hours.open.split(":").map(Number);
    const [ch, cm] = hours.close.split(":").map(Number);
    const open = fromLagos(p.y, p.m, p.d, oh, om).getTime();
    const close = fromLagos(p.y, p.m, p.d, ch, cm).getTime();
    let t = Math.max(open, Math.ceil(earliest / stepMs) * stepMs);
    for (; t <= close - stepMs && out.length < max; t += stepMs) {
      const tp = lagosParts(new Date(t));
      out.push({
        iso: new Date(t).toISOString(),
        label: `${off === 0 ? "Today" : "Tomorrow"}, ${clock(t)}`,
        key: `slot:${tp.y}${pad(tp.m)}${pad(tp.d)}:${pad(tp.h)}${pad(tp.min)}`,
      });
    }
  }
  return out;
}

/** Is the shop open right now (Lagos time)? */
export function isOpenNow(s: BusinessSettings, now = new Date()): boolean {
  const p = lagosParts(now);
  const h = s.hours[DAYS[p.dow]];
  if (!h || h.closed) return false;
  const cur = p.h * 60 + p.min;
  const [oh, om] = h.open.split(":").map(Number);
  const [ch, cm] = h.close.split(":").map(Number);
  return cur >= oh * 60 + om && cur < ch * 60 + cm;
}
