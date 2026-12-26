import { type Hold, type Load, type Spot, sizeOf } from '../../shared/load.ts';

/** One piece to load. `stop` counts from 1, the first stop of the trip. */
export type Piece = {
  key: string;
  order: number;
  n: number;
  stop: number;
  length: number;
  width: number;
  height: number;
  kg: number;
};
export type Placed = Piece & Omit<Spot, 'order' | 'n'>;

export const piecesOf = (stops: Load['stops']): Piece[] =>
  stops.flatMap((o, i) => {
    const { pieces, ...size } = sizeOf(o);
    return Array.from({ length: pieces }, (_, n) => ({
      ...size,
      ...{ key: `${o.id}-${n}`, order: o.id, n, stop: i + 1, kg: o.kg / pieces },
    }));
  });

/** What a piece takes of the floor: along the vehicle, and across it. */
export const along = (p: Piece & { turned: boolean }) => (p.turned ? p.width : p.length);
export const across = (p: Piece & { turned: boolean }) => (p.turned ? p.length : p.width);

const share = (a: number, long: number, b: number, other: number) =>
  Math.max(0, Math.min(a + long, b + other) - Math.max(a, b));
const inX = (a: Placed, b: Placed) => share(a.x, along(a), b.x, along(b));
const inY = (a: Placed, b: Placed) => share(a.y, a.height, b.y, b.height);
const inZ = (a: Placed, b: Placed) => share(a.z, across(a), b.z, across(b));

/** Inside the vehicle, not in another piece, and standing on something. */
export function fits(p: Placed, others: Placed[], hold: Hold) {
  if (p.x < 0 || p.y < 0 || p.z < 0) return false;
  if (p.x + along(p) > hold.length || p.z + across(p) > hold.width) return false;
  if (p.y + p.height > hold.height) return false;
  if (others.some((o) => inX(p, o) && inY(p, o) && inZ(p, o))) return false;
  if (p.y === 0) return true;
  const held = under(p, others).reduce((sum, o) => sum + inX(p, o) * inZ(p, o), 0);
  return held >= 0.7 * along(p) * across(p);
}
const under = (p: Placed, others: Placed[]) =>
  others.filter((o) => o.y + o.height === p.y && inX(p, o) && inZ(p, o));

/** Pieces of later stops that have to come out before this one can: on top of it, or on its way to the door. */
export const inTheWay = (p: Placed, all: Placed[]) =>
  all.filter(
    (o) =>
      o.stop > p.stop &&
      ((o.y >= p.y + p.height && inX(p, o) && inZ(p, o)) ||
        (o.x >= p.x + along(p) && inY(p, o) && inZ(p, o))),
  );

/** Puts a piece down at a place on the floor, or on what stands there. */
export function drop(p: Placed, others: Placed[], hold: Hold): Placed | null {
  const x = Math.round(Math.min(Math.max(0, p.x), hold.length - along(p)));
  const z = Math.round(Math.min(Math.max(0, p.z), hold.width - across(p)));
  const flat = { ...p, x, z, y: 0 };
  const tops = others.filter((o) => inX(flat, o) && inZ(flat, o)).map((o) => o.y + o.height);
  const down = { ...flat, y: Math.max(0, ...tops) };
  return fits(down, others, hold) ? down : null;
}

/** The place closest to where someone wants it that has room for it. */
export function nearest(p: Placed, others: Placed[], hold: Hold) {
  let best: Placed | null = null;
  const away = (o: Placed) => Math.hypot(o.x - p.x, o.z - p.z);
  for (let x = 0; x <= hold.length - along(p); x += 10)
    for (let z = 0; z <= hold.width - across(p); z += 10) {
      const at = { ...p, x, z };
      if (best && away(at) >= away(best)) continue;
      const down = drop(snap(at, others, hold), others, hold) ?? drop(at, others, hold);
      if (down && (!best || away(down) < away(best))) best = down;
    }
  return best;
}

/** Slides a piece to the nearest edge, so that small gaps close by themselves. */
export function snap(p: Placed, others: Placed[], hold: Hold, reach = 14): Placed {
  const near = (at: number, long: number, edges: number[]) => {
    const to = edges.flatMap((e) => [e, e - long]);
    const best = to.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
    return Math.abs(best - at) <= reach ? best : at;
  };
  const xs = [0, hold.length, ...others.flatMap((o) => [o.x, o.x + along(o)])];
  const zs = [0, hold.width, ...others.flatMap((o) => [o.z, o.z + across(o)])];
  return { ...p, x: near(p.x, along(p), xs), z: near(p.z, across(p), zs) };
}

/** After a move: whatever lost its support comes down. What has no place any more is not returned. */
export function settle(placed: Placed[], hold: Hold) {
  const done: Placed[] = [];
  for (const p of [...placed].sort((a, b) => a.y - b.y)) {
    const down = drop(p, done, hold);
    if (down) done.push(down);
  }
  return done;
}

/** The load as it was left: packed until someone moves a piece; from then on new pieces wait on the dock. */
export function arrange(load: Pick<Load, 'stops' | 'spots'>, hold: Hold) {
  const pieces = piecesOf(load.stops);
  if (!load.spots) return pack(pieces, hold);
  const known = new Map(load.spots.map((s) => [`${s.order}-${s.n}`, s]));
  const placed = settle(
    pieces.flatMap((p) => {
      const s = known.get(p.key);
      return s ? [{ ...p, x: s.x, y: s.y, z: s.z, turned: s.turned }] : [];
    }),
    hold,
  );
  const inside = new Set(placed.map((p) => p.key));
  return { placed, left: pieces.filter((p) => !inside.has(p.key)) };
}
export const spotsOf = (placed: Placed[]): Spot[] =>
  placed.map(({ order, n, x, y, z, turned }) => ({ order, n, x, y, z, turned }));

/** Loads by hand first, then the rest: the last stop goes in first, as near to the cab as it can. */
export function pack(pieces: Piece[], hold: Hold, spots: Spot[] = []) {
  const placed: Placed[] = [];
  const known = new Map(spots.map((s) => [`${s.order}-${s.n}`, s]));
  // From the floor up, or nothing would stand on anything yet.
  for (const s of [...spots].sort((a, b) => a.y - b.y)) {
    const piece = pieces.find((p) => p.key === `${s.order}-${s.n}`);
    if (!piece) continue;
    const at = { ...piece, x: s.x, y: s.y, z: s.z, turned: s.turned };
    if (fits(at, placed, hold)) placed.push(at);
    else known.delete(piece.key);
  }
  const rest = pieces
    .filter((p) => !known.has(p.key))
    .sort((a, b) => b.stop - a.stop || b.kg - a.kg || a.n - b.n);
  const left: Piece[] = [];
  for (const piece of rest) {
    const corners = [
      { x: 0, y: 0, z: 0 },
      ...placed.flatMap((o) => [
        { x: o.x + along(o), y: 0, z: o.z },
        { x: o.x + along(o), y: 0, z: 0 },
        { x: o.x, y: o.y + o.height, z: o.z },
        { x: o.x, y: o.y, z: o.z + across(o) },
        { x: 0, y: 0, z: o.z + across(o) },
      ]),
    ];
    let best: Placed | null = null;
    for (const turned of [false, true])
      for (const corner of corners) {
        const at = { ...piece, ...corner, turned };
        if (best && !before(at, best)) continue;
        if (!fits(at, placed, hold) || inTheWay(at, placed).length) continue;
        // Nothing heavy on something light.
        if (under(at, placed).some((o) => o.kg < at.kg * 0.8)) continue;
        best = at;
      }
    if (best) placed.push(best);
    else left.push(piece);
  }
  return { placed, left };
}
const before = (a: Placed, b: Placed) =>
  (a.x + along(a) - (b.x + along(b)) || a.y - b.y || a.z - b.z) < 0;

/** The order in which people carry the pieces in: cab first, from the floor up. */
export const carried = (placed: Placed[]) => {
  const left = [...placed].sort((a, b) => b.stop - a.stop || a.x - b.x || a.y - b.y || a.z - b.z);
  const done: Placed[] = [];
  while (left.length) {
    // Whatever stands under a piece, or behind it, goes in before it.
    const i = left.findIndex((p) => !left.some((o) => o !== p && first(o, p)));
    done.push(...left.splice(Math.max(0, i), 1));
  }
  return done;
};
const first = (a: Placed, b: Placed) =>
  (a.y + a.height <= b.y && inX(a, b) > 0 && inZ(a, b) > 0) ||
  (a.x + along(a) <= b.x && inY(a, b) > 0 && inZ(a, b) > 0);

/** One color for each stop. The number is on the piece as well. */
const COLORS = ['#5b9bd5', '#e8694a', '#55b373', '#f2c230', '#b98ad0', '#ef9fb7', '#62c3bf'];
export const colorOf = (stop: number) => COLORS[(stop - 1) % COLORS.length] as string;
