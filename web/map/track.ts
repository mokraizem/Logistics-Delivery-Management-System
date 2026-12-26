import type { Position } from '../../shared/orders.ts';
import { meters } from '../../shared/roads.ts';

export type Fix = { lon: number; lat: number; kmh: number; heading: number | null };

/** No vehicle covers this in a second: the report comes from another trip. */
const LEAP = 60;
const leaps = (a: Position, b: Position) => meters(a, b) > (LEAP * (b.at - a.at)) / 1000;

/** Where a vehicle was at a moment, smoothly between two reports. `track` is oldest first. */
export function fixAt(track: Position[], time: number): Fix | null {
  const i = track.findLastIndex((p) => p.at <= time);
  const a = track[i];
  if (!a) return null;
  const b = track[i + 1];
  if (!b || leaps(a, b)) return { ...a, heading: null };
  const share = (time - a.at) / (b.at - a.at);
  const [east, north] = [(b.lon - a.lon) * 100_600, (b.lat - a.lat) * 111_200];
  return {
    lon: a.lon + (b.lon - a.lon) * share,
    lat: a.lat + (b.lat - a.lat) * share,
    kmh: b.kmh,
    heading: Math.hypot(east, north) > 3 ? (Math.atan2(east, north) * 180) / Math.PI : null,
  };
}

/** The way driven until a moment, as lines that break where a trip started over. */
export function trailUntil(track: Position[], time: number): [number, number][][] {
  const lines: [number, number][][] = [];
  let last: Position | undefined;
  for (const p of track) {
    if (p.at > time) break;
    if (!last || leaps(last, p)) lines.push([]);
    lines.at(-1)?.push([p.lon, p.lat]);
    last = p;
  }
  return lines.filter((l) => l.length > 1);
}
