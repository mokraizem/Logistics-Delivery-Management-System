import type { Stage } from './orders.ts';

/** The three ways a day can end for an order, best first. */
export const ENDS = ['on_time', 'late', 'missed'] as const;
export type End = (typeof ENDS)[number];
export const RANGES = [7, 30, 90] as const;

/** One order that was due on a day that is over. */
export type Finished = {
  /** Nothing for the platform: it counts orders of companies, but does not open them. */
  id: number | null;
  /** As 2026-12-31. */
  day: string;
  town: string;
  /** The driver, or for the platform the company. */
  by: string | null;
  end: End;
  /** Minutes after the end of the promised window. */
  late: number;
  /** Why it was put on hold, if it did not arrive. */
  hold: string | null;
};
export type Report = { from: string; to: string; orders: Finished[] };

/**
 * How an order ended. `done` is when it was handed over, in minutes after the first minute of its day,
 * and `to` the end of its window. Nothing when the customer or the office called it off before anything went wrong.
 */
export function ending(o: { stage: Stage; to: number; done: number | null; hold: string | null }) {
  if (o.stage === 'cancelled' && !o.hold) return null;
  if (o.stage !== 'delivered' || o.done === null) return { end: 'missed' as const, late: 0 };
  const late = Math.max(0, Math.round(o.done - o.to));
  return { end: late ? ('late' as const) : ('on_time' as const), late };
}

export type Counts = Record<End, number>;
/** Counts by any property, the largest group first. */
export function groups(orders: Finished[], keyOf: (o: Finished) => string | null) {
  const all = new Map<string, Counts>();
  for (const o of orders) {
    const key = keyOf(o);
    if (key === null) continue;
    const counts = all.get(key) ?? { on_time: 0, late: 0, missed: 0 };
    counts[o.end]++;
    all.set(key, counts);
  }
  return [...all].sort(([, a], [, b]) => total(b) - total(a));
}
export const total = (c: Counts) => c.on_time + c.late + c.missed;
