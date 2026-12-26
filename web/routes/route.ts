import { BASE, type Base } from '../../shared/places.ts';
import {
  type Driver,
  dayOf,
  driveMeters,
  driveMinutes,
  type Order,
  type Slot,
  STEP,
} from '../board/plan.ts';

/** Steps the search may take. Eight free stops or so are always solved to the end; more, very nearly. */
const PATIENCE = 60_000;
const round = (minute: number) => Math.ceil(minute / STEP) * STEP;

export type Route = Base & {
  /** Stops that stay as they are: delivered, or on the road. */
  done: (Order & { start: number })[];
  /** Stops still to come, in order. */
  open: (Order & { start: number })[];
  /** Where the driver is free again, and when. */
  from: string;
  free: number;
};

export function routeOf(orders: Order[], driver: Driver, now: number): Route {
  const day = dayOf(orders, driver.id);
  const done = day.filter((o) => o.stage !== 'assigned');
  const last = done.at(-1);
  const { depot, traffic } = { ...BASE, ...driver };
  return {
    ...{ depot, traffic, done },
    open: day.filter((o) => o.stage === 'assigned'),
    from: last?.town ?? depot,
    free: Math.max(now, driver.from, last ? last.start + last.minutes : 0),
  };
}

type Way = Base & { late: number; drive: number; at: number; place: string };
const cost = (w: Way) => w.late * 1000 + w.drive + w.at / 10_000;

/** One stop further. A locked stop keeps its time; any other starts as early as its customer allows. */
function next(way: Way, o: Order & { start: number }, locked: boolean) {
  const drive = driveMinutes(way.place, o.town, way.traffic);
  const arrives = way.at + drive;
  const start = locked ? o.start : round(Math.max(arrives, o.from));
  const late = way.late + Math.max(0, start - o.to) + Math.max(0, arrives - start);
  const then = { late, drive: way.drive + drive, at: start + o.minutes, place: o.town };
  return { start, way: { ...way, ...then } };
}
const setOff = ({ depot, traffic, free, from }: Route): Way => ({
  ...{ depot, traffic, late: 0, drive: 0, at: free, place: from },
});

/** The times that follow from an order of stops. */
export function timesFor(r: Route, open: Route['open'], locked: Set<number>): Slot[] {
  let way = setOff(r);
  return open.map((o) => {
    const step = next(way, o, locked.has(o.id));
    way = step.way;
    return { id: o.id, start: step.start };
  });
}

/** Driving still to do, with the way back to the depot. */
export function driving(r: Route, open: Route['open']) {
  const places = [r.from, ...open.map((o) => o.town), r.depot];
  let [minutes, meters] = [0, 0];
  places.forEach((place, i) => {
    const before = places[i - 1];
    if (!before) return;
    minutes += driveMinutes(before, place, r.traffic);
    meters += driveMeters(before, place);
  });
  return { minutes, meters };
}

const total = (w: Way) =>
  cost({ ...w, drive: w.drive + driveMinutes(w.place, w.depot, w.traffic) });

/** How good an order of stops is; lower is better. On time counts first, then the driving. */
export const score = (r: Route, open: Route['open'], locked: Set<number>) =>
  total(open.reduce((way, o) => next(way, o, locked.has(o.id)).way, setOff(r)));

/** The order of stops with the best score. */
export function bestOrder(r: Route, locked: Set<number>): Route['open'] {
  let best = r.open;
  let least = score(r, r.open, locked);
  let steps = 0;
  const search = (way: Way, taken: Route['open'], left: Route['open']) => {
    if (++steps > PATIENCE || cost(way) >= least) return;
    if (!left.length) {
      if (total(way) < least) [best, least] = [taken, total(way)];
      return;
    }
    const near = [...left].sort(
      (a, b) => driveMinutes(way.place, a.town) - driveMinutes(way.place, b.town),
    );
    // Locked stops follow each other in time.
    const first = left.filter((o) => locked.has(o.id)).sort((a, b) => a.start - b.start)[0];
    for (const o of near) {
      if (locked.has(o.id) && o !== first) continue;
      search(
        next(way, o, locked.has(o.id)).way,
        [...taken, o],
        left.filter((x) => x !== o),
      );
    }
  };
  search(setOff(r), [], r.open);
  return best;
}

/** Another stop, put where it costs least. */
export function withStop(r: Route, order: Order, locked: Set<number>): Route['open'] {
  const o = { ...order, start: 0 };
  const ways = [...r.open, o].map((_, i) => [...r.open.slice(0, i), o, ...r.open.slice(i)]);
  return ways.reduce((a, b) => (score(r, b, locked) < score(r, a, locked) ? b : a));
}

/** Minutes of driving a stop adds to the way around it. */
export function detour(before: string, town: string, after: string, traffic?: number) {
  const drive = (a: string, b: string) => driveMinutes(a, b, traffic);
  return drive(before, town) + drive(town, after) - drive(before, after);
}
