import drive from '../../shared/drive.json' with { type: 'json' };
import type { Stage } from '../../shared/orders.ts';
import { DEPOT } from '../../shared/places.ts';

export type Order = {
  id: number;
  customer: string;
  town: string;
  goods: string;
  kg: number;
  /** Minutes at the door. */
  minutes: number;
  /** Delivery window, in minutes after midnight. */
  from: number;
  to: number;
  stage: Stage;
  driver: string | null;
  start: number | null;
  hold: string | null;
  /** Who takes care of its problem. */
  handler?: string | null;
};

export type Driver = {
  id: string;
  name: string;
  /** Empty until a Company Admin says what they drive. */
  vehicle: string;
  capacity: number;
  from: number;
  to: number;
  /** Not at work on the day shown. */
  off?: boolean;
};

/** What stops a plan, and what the dispatcher should know but may accept. */
export type Verdict = { problem: Issue | null; warnings: Issue[] };

/** A fact about a plan. `web/text.ts` puts it into words. */
export type Issue =
  | { is: 'gone'; id: number }
  | { is: 'held'; id: number; hold: string }
  | { is: 'started'; id: number; stage: Stage }
  | { is: 'past'; start: number }
  | { is: 'no_vehicle'; driver: string }
  | { is: 'off'; driver: string }
  | { is: 'hours'; driver: string; from: number; to: number }
  | { is: 'heavy'; vehicle: string; kg: number }
  | { is: 'overlap'; driver: string }
  | { is: 'drive'; drive: number; from: string; to: string; free: number }
  | { is: 'window'; customer: string; from: number; to: number }
  | { is: 'other_day'; id: number }
  | { is: 'full' }
  | { is: 'mixed' };

export type Slot = { id: number; start: number };

export const DAY = { from: 6 * 60, to: 20 * 60 };
export const STEP = 15;

/** The roads are never empty: this much longer than at the speed limit. An estimate, not measured. */
const TRAFFIC = 1.4;

// shortcut: one point per area, so by road between areas; use OSRM once orders have exact addresses
function byRoad(a: string, b: string): [seconds: number, meters: number] {
  if (a === b) return [0, 0];
  const found = (drive as Record<string, number[]>)[`${a}>${b}`];
  if (!found) throw new Error(`No road from ${a} to ${b}`);
  return found as [number, number];
}
export const driveMinutes = (a: string, b: string) =>
  Math.ceil((byRoad(a, b)[0] * TRAFFIC) / 300) * 5;
export const driveMeters = (a: string, b: string) => byRoad(a, b)[1];

export const clock = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const canMove = (o: Order) => o.stage === 'waiting' || o.stage === 'assigned';

export const dayOf = (orders: Order[], driver: string) =>
  orders
    .filter((o): o is Order & { start: number } => o.driver === driver && o.start !== null)
    .sort((a, b) => a.start - b.start);

/** The order a driver is taking to its door, and the stop they come from. */
export function trip(orders: Order[], driver: string) {
  const day = dayOf(orders, driver);
  const i = day.findLastIndex((o) => o.stage === 'moving');
  const order = day[i];
  if (!order) return null;
  const from = day[i - 1]?.town ?? DEPOT;
  return { order, from: from === order.town ? DEPOT : from };
}

/** Drive to each stop from the one before it, and the gap there is to do it in. */
export function legs(orders: Order[], driver: Driver) {
  let place = DEPOT;
  let free = driver.from;
  return dayOf(orders, driver.id).map((o) => {
    const leg = { order: o, from: place, drive: driveMinutes(place, o.town), free };
    place = o.town;
    free = o.start + o.minutes;
    return leg;
  });
}

/** Moves placed orders by the same amount as the grabbed one; waiting orders follow in turn. */
export function slotsFor(orders: Order[], ids: number[], grabbed: number, start: number): Slot[] {
  const base = orders.find((o) => o.id === grabbed)?.start ?? null;
  const picked = ids
    .map((id) => orders.find((o) => o.id === id))
    .filter((o) => o !== undefined)
    .sort(
      (a, b) =>
        (a.start ?? Infinity) - (b.start ?? Infinity) ||
        Number(b.id === grabbed) - Number(a.id === grabbed),
    );
  let next = start;
  let place: string | null = null;
  return picked.map((o) => {
    const drive = place ? Math.ceil(driveMinutes(place, o.town) / STEP) * STEP : 0;
    const at = base !== null && o.start !== null ? start + o.start - base : next + drive;
    next = at + o.minutes;
    place = o.town;
    return { id: o.id, start: at };
  });
}

export function place(orders: Order[], slots: Slot[], driver: string): Order[] {
  return orders.map((o) => {
    const slot = slots.find((s) => s.id === o.id);
    return slot ? { ...o, driver, start: slot.start, stage: 'assigned' } : o;
  });
}

export function judge(orders: Order[], slots: Slot[], driver: Driver, now: number): Verdict {
  const stop = (problem: Issue): Verdict => ({ problem, warnings: [] });
  if (!driver.vehicle) return stop({ is: 'no_vehicle', driver: driver.name });
  if (driver.off) return stop({ is: 'off', driver: driver.name });
  for (const { id, start } of slots) {
    const o = orders.find((x) => x.id === id);
    if (!o) return stop({ is: 'gone', id });
    if (o.stage === 'held') return stop({ is: 'held', id, hold: o.hold ?? '' });
    if (!canMove(o)) return stop({ is: 'started', id, stage: o.stage });
    if (start < now) return stop({ is: 'past', start });
    if (start < driver.from || start + o.minutes > driver.to)
      return stop({ is: 'hours', driver: driver.name, from: driver.from, to: driver.to });
  }

  const after = place(orders, slots, driver.id);
  const day = legs(after, driver);
  const load = day.reduce((sum, l) => sum + l.order.kg, 0);
  if (load > driver.capacity)
    return stop({ is: 'heavy', vehicle: driver.vehicle, kg: load - driver.capacity });

  const warnings: Issue[] = [];
  let overlap = false;
  const moved = new Set(slots.map((s) => s.id));
  day.forEach((l, i) => {
    const { order: o } = l;
    const touched = moved.has(o.id) || (i > 0 && moved.has(day[i - 1]?.order.id ?? -1));
    if (!touched) return;
    if (o.start < l.free) overlap = true;
    else if (o.start - l.free < l.drive)
      warnings.push({
        is: 'drive',
        drive: l.drive,
        from: l.from,
        to: o.town,
        free: o.start - l.free,
      });
    if (moved.has(o.id) && (o.start < o.from || o.start > o.to))
      warnings.push({ is: 'window', customer: o.customer, from: o.from, to: o.to });
  });
  if (overlap) return stop({ is: 'overlap', driver: driver.name });
  return { problem: null, warnings };
}

/** First start with no warnings, else the first one that is merely possible. */
export function firstFree(orders: Order[], id: number, driver: Driver, now: number): number | null {
  let possible: number | null = null;
  for (let t = Math.ceil(Math.max(now, driver.from) / STEP) * STEP; t < driver.to; t += STEP) {
    const v = judge(orders, [{ id, start: t }], driver, now);
    if (v.problem) continue;
    if (v.warnings.length === 0) return t;
    possible ??= t;
  }
  return possible;
}

/** The driver who can take it first, and if that is possible without any warning. */
export function bestFix(orders: Order[], id: number, drivers: Driver[], now: number) {
  const free = drivers.flatMap((driver) => {
    const start = firstFree(orders, id, driver, now);
    if (start === null) return [];
    const clean = judge(orders, [{ id, start }], driver, now).warnings.length === 0;
    return [{ driver, start, clean }];
  });
  return free.sort((a, b) => Number(b.clean) - Number(a.clean) || a.start - b.start)[0] ?? null;
}

export type Whereabouts =
  | { kind: 'here'; place: string; order?: Order; until: number | null }
  | { kind: 'driving'; from: string; to: string; share: number; until: number };

/** Where a driver is at a time, leaving each place just in time for the next stop. */
export function whereAt(orders: Order[], driver: Driver, time: number): Whereabouts {
  let place = DEPOT;
  for (const { order: o, from, drive, free } of legs(orders, driver)) {
    const leave = Math.max(free, o.start - drive);
    if (time < leave) return { kind: 'here', place: from, until: leave };
    if (time < o.start)
      return {
        kind: 'driving',
        from,
        to: o.town,
        share: (time - leave) / (o.start - leave),
        until: o.start,
      };
    if (time < o.start + o.minutes)
      return { kind: 'here', place: o.town, order: o, until: o.start + o.minutes };
    place = o.town;
  }
  return { kind: 'here', place, until: null };
}

/** Why an order needs a person, worst first. */
export type Need = { id: number } & (
  | { why: 'late'; due: number }
  | { why: 'not_left'; driver: string; start: number }
  | { why: 'held'; hold: string }
  | { why: 'overdue'; day: string }
  | { why: 'nobody'; to: number }
  | { why: 'no_time'; driver: string }
  | { why: 'tight'; issue: Issue }
);
const RANK: Need['why'][] = ['late', 'not_left', 'held', 'overdue', 'nobody', 'no_time', 'tight'];

export function needs(
  orders: Order[],
  overdue: (Order & { day: string })[],
  drivers: Driver[],
  now: number,
): Need[] {
  const found = orders.flatMap((o): Need[] => {
    const { id, start } = o;
    const driver = drivers.find((d) => d.id === o.driver);
    if (o.stage === 'held') return [{ id, why: 'held', hold: o.hold ?? '' }];
    if (o.stage === 'waiting') return [{ id, why: 'nobody', to: o.to }];
    const due = Math.max(o.to, (start ?? 0) + o.minutes);
    if (o.stage === 'moving' && due < now) return [{ id, why: 'late', due }];
    if (o.stage !== 'assigned' || !driver) return [];
    // Assigned before orders had a planned time.
    if (start === null) return [{ id, why: 'no_time', driver: driver.name }];
    if (start < now) return [{ id, why: 'not_left', driver: driver.name, start }];
    const { problem, warnings } = judge(orders, [{ id, start }], driver, now);
    const issue = problem ?? warnings[0];
    return issue ? [{ id, why: 'tight', issue }] : [];
  });
  const old = overdue.map((o): Need => ({ id: o.id, why: 'overdue', day: o.day }));
  const by = (n: Need) => (n.why === 'nobody' ? n.to : 0);
  return [...found, ...old].sort(
    (a, b) => RANK.indexOf(a.why) - RANK.indexOf(b.why) || by(a) - by(b) || a.id - b.id,
  );
}
