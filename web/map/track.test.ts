import assert from 'node:assert/strict';
import { test } from 'node:test';
import { along, meters, road, secondsLeft } from '../../shared/roads.ts';
import { fixAt, trailUntil } from './track.ts';

test('drives a real road from one area to the next', () => {
  const line = road('Al Quoz', 'Deira');
  const [start, end] = [line[0], line.at(-1)];
  assert.ok(start && end && line.length > 20);
  // 14 km apart as the crow flies.
  assert.ok(meters(start, end) > 12_000 && end.s > 600 && end.s < 1800);
  const half = along(line, end.s / 2);
  assert.ok(half && half.kmh > 20 && half.kmh < 121);
  assert.ok(Math.abs(secondsLeft(line, half) - end.s / 2) < 2);
  assert.equal(along(line, 9999)?.kmh, 0);
  assert.deepEqual(road('Deira', 'Deira'), []);
});

test('moves smoothly between reports, and does not slide across town when a trip restarts', () => {
  const at = (s: number, lon: number) => ({ driver: 'a', at: s * 1000, lon, lat: 25, kmh: 50 });
  const track = [at(0, 55), at(10, 55.001), at(20, 55.3), at(30, 55.301)];
  assert.equal(fixAt(track, -1), null);
  assert.equal(fixAt(track, 5000)?.lon.toFixed(4), '55.0005');
  assert.equal(fixAt(track, 5000)?.heading, 90);
  assert.equal(fixAt(track, 19_000)?.lon, 55.001);
  assert.equal(fixAt(track, 99_000)?.lon, 55.301);
  assert.equal(trailUntil(track, 99_000).length, 2);
});
