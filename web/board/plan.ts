export type Stage = 'waiting' | 'assigned' | 'moving' | 'delivered' | 'held';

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
  hold?: string;
};

export type Driver = {
  id: string;
  name: string;
  vehicle: string;
  capacity: number;
  from: number;
  to: number;
};

/** What stops a plan, and what the dispatcher should know but may accept. */
export type Verdict = { problem: string | null; warnings: string[] };

export type Slot = { id: number; start: number };

export const DAY = { from: 6 * 60, to: 20 * 60 };
export const STEP = 15;

const DEPOT = 'Leeds';
const PLACES: Record<string, [lat: number, lon: number]> = {
  Leeds: [53.8, -1.549],
  Barnsley: [53.553, -1.481],
  Bradford: [53.795, -1.759],
  Castleford: [53.726, -1.363],
  Dewsbury: [53.691, -1.633],
  Doncaster: [53.523, -1.133],
  Goole: [53.703, -0.874],
  Halifax: [53.725, -1.863],
  Harrogate: [53.992, -1.541],
  Huddersfield: [53.645, -1.785],
  Keighley: [53.868, -1.906],
  Otley: [53.906, -1.691],
  Pontefract: [53.691, -1.309],
  Selby: [53.783, -1.067],
  Skipton: [53.962, -2.017],
  Wakefield: [53.683, -1.499],
  Wetherby: [53.928, -1.387],
  York: [53.96, -1.08],
};

// shortcut: straight line plus 30% at 60 km/h, replace with OSRM road times in Phase 4
export function driveMinutes(a: string, b: string): number {
  const [p, q] = [PLACES[a], PLACES[b]];
  if (!p || !q) throw new Error(`No location for ${p ? b : a}`);
  const north = (p[0] - q[0]) * 111.2;
  const east = (p[1] - q[1]) * 111.2 * Math.cos((p[0] * Math.PI) / 180);
  return Math.ceil((Math.hypot(north, east) * 1.3) / 5) * 5;
}

export const clock = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const canMove = (o: Order) => o.stage === 'waiting' || o.stage === 'assigned';

export const dayOf = (orders: Order[], driver: string) =>
  orders
    .filter((o): o is Order & { start: number } => o.driver === driver && o.start !== null)
    .sort((a, b) => a.start - b.start);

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
  const stop = (problem: string): Verdict => ({ problem, warnings: [] });
  for (const { id, start } of slots) {
    const o = orders.find((x) => x.id === id);
    if (!o) return stop(`Order ${id} no longer exists`);
    if (o.stage === 'held') return stop(`Order ${id} is on hold. ${o.hold}`);
    if (!canMove(o))
      return stop(`Order ${id} is already ${o.stage === 'moving' ? 'on the road' : 'delivered'}`);
    if (start < now) return stop(`${clock(start)} has already passed`);
    if (start < driver.from || start + o.minutes > driver.to)
      return stop(`${driver.name} works ${clock(driver.from)} to ${clock(driver.to)}`);
  }

  const after = place(orders, slots, driver.id);
  const day = legs(after, driver);
  const load = day.reduce((sum, l) => sum + l.order.kg, 0);
  if (load > driver.capacity)
    return stop(
      `${driver.vehicle} would be ${(load - driver.capacity).toLocaleString('en-GB')} kg overweight`,
    );

  const warnings: string[] = [];
  const moved = new Set(slots.map((s) => s.id));
  day.forEach((l, i) => {
    const { order: o } = l;
    const touched = moved.has(o.id) || (i > 0 && moved.has(day[i - 1]?.order.id ?? -1));
    if (!touched) return;
    if (o.start < l.free) warnings.unshift('overlap');
    else if (o.start - l.free < l.drive)
      warnings.push(
        `${l.drive} min drive from ${l.from} to ${o.town}, only ${o.start - l.free} min free`,
      );
    if (moved.has(o.id) && (o.start < o.from || o.start > o.to))
      warnings.push(`${o.customer} expects delivery ${clock(o.from)} to ${clock(o.to)}`);
  });
  if (warnings[0] === 'overlap') return stop(`${driver.name} has another stop at that time`);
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
