import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Driver, Order } from '../board/plan.ts';
import { bestOrder, driving, routeOf, timesFor, withStop } from './route.ts';

const ann: Driver = { id: 'a', name: 'Ann', vehicle: 'Van', capacity: 999, from: 480, to: 1200 };
const stop = (id: number, town: string, start: number, more: Partial<Order> = {}): Order => ({
  ...{ id, town, start, customer: '', goods: '', kg: 1, minutes: 30, from: 480, to: 1200 },
  ...{ stage: 'assigned', driver: 'a', hold: null, ...more },
});
const ids = (all: { id: number }[]) => all.map((o) => o.id);
// There and back twice: the marina and Jebel Ali lie south-west, Deira and Al Mamzar north-east.
const day = [
  stop(1, 'Dubai Marina', 540),
  stop(2, 'Deira', 660),
  stop(3, 'Jebel Ali', 780),
  stop(4, 'Al Mamzar', 900),
];

test('visits each side of the city once, and says what that saves', () => {
  const r = routeOf(day, ann, 480);
  const best = bestOrder(r, new Set());
  const sides = ids(best).map((id) => id % 2);
  assert.equal(sides[0], sides[1]);
  assert.equal(sides[2], sides[3]);
  assert.ok(driving(r, r.open).minutes - driving(r, best).minutes >= 60);
});

test('being on time comes before a short way', () => {
  const early = day.map((o) => (o.id === 4 ? { ...o, to: 520 } : o));
  assert.equal(bestOrder(routeOf(early, ann, 480), new Set())[0]?.id, 4);
});

test('locked stops keep their time, and what is on the road stays first', () => {
  const r = routeOf(day, ann, 480);
  const locked = new Set([3]);
  const times = timesFor(r, bestOrder(r, locked), locked);
  assert.equal(times.find((s) => s.id === 3)?.start, 780);
  assert.ok(times.every((s, i) => s.start >= (times[i - 1]?.start ?? 0) + 30 || i === 0));

  const moving = day.map((o) => (o.id === 1 ? { ...o, stage: 'moving' as const } : o));
  const later = routeOf(moving, ann, 600);
  assert.deepEqual([ids(later.done), later.from, later.free], [[1], 'Dubai Marina', 600]);
});

test('another stop goes where it costs least', () => {
  const r = routeOf([stop(1, 'Dubai Marina', 540), stop(2, 'Deira', 660)], ann, 480);
  assert.deepEqual(ids(withStop(r, stop(3, 'Jebel Ali', 0), new Set())).at(-1), 2);
});

test('a long day is still answered quickly, and never made worse', () => {
  const towns = ['Deira', 'Jebel Ali', 'Mirdif', 'Dubai Marina', 'Al Qusais', 'Motor City'];
  const long = Array.from({ length: 14 }, (_, i) =>
    stop(i, towns[i % 6] as string, 500 + i * 45, { minutes: 5 }),
  );
  const r = routeOf(long, ann, 480);
  const began = performance.now();
  const best = bestOrder(r, new Set());
  assert.ok(performance.now() - began < 1500);
  assert.equal(best.length, 14);
  assert.ok(driving(r, best).minutes <= driving(r, r.open).minutes);
});
