import roads from './roads.json' with { type: 'json' };

/** A point on a road, and the seconds it takes to get there from the start. */
export type RoadPoint = { lon: number; lat: number; s: number };

/** Meters between two points; exact enough within one city. */
export const meters = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) =>
  Math.hypot((a.lon - b.lon) * 100_600, (a.lat - b.lat) * 111_200);

/**
 * The fastest way by road between two areas, or nothing when they are the same.
 * shortcut: one point per area, worked out once from the map data, replace with OSRM in Phase 4
 */
export function road(from: string, to: string): RoadPoint[] {
  const steps = (roads as Record<string, number[]>)[`${from}>${to}`] ?? [];
  const line: RoadPoint[] = [];
  let [x, y, s] = [0, 0, 0];
  for (let i = 0; i < steps.length; i += 3) {
    x += steps[i] ?? 0;
    y += steps[i + 1] ?? 0;
    s += steps[i + 2] ?? 0;
    line.push({ lon: x / 1e5, lat: y / 1e5, s });
  }
  return line;
}

/** Where a vehicle is after so many seconds on the road, and how fast it goes there. */
export function along(line: RoadPoint[], s: number) {
  const next = line.findIndex((p) => p.s > s);
  const b = line[next];
  const a = line[next - 1];
  const end = line.at(-1);
  if (!a || !b) return end && { lon: end.lon, lat: end.lat, kmh: 0 };
  const share = (s - a.s) / (b.s - a.s);
  return {
    lon: a.lon + (b.lon - a.lon) * share,
    lat: a.lat + (b.lat - a.lat) * share,
    kmh: Math.round((meters(a, b) / (b.s - a.s)) * 3.6),
  };
}

/** The seconds still to drive from the point of the road nearest to where the vehicle is. */
export function secondsLeft(line: RoadPoint[], at: { lon: number; lat: number }): number {
  let best = { off: Number.POSITIVE_INFINITY, s: 0 };
  for (const [i, b] of line.entries()) {
    const a = line[i - 1] ?? b;
    const [dx, dy] = [(b.lon - a.lon) * 100_600, (b.lat - a.lat) * 111_200];
    const [px, py] = [(at.lon - a.lon) * 100_600, (at.lat - a.lat) * 111_200];
    const share = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
    const off = Math.hypot(px - dx * share, py - dy * share);
    if (off < best.off) best = { off, s: a.s + (b.s - a.s) * share };
  }
  return (line.at(-1)?.s ?? 0) - best.s;
}
