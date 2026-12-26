import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Hold, Load } from '../../shared/load.ts';
import {
  along,
  arrange,
  carried,
  drop,
  fits,
  inTheWay,
  nearest,
  pack,
  piecesOf,
  spotsOf,
} from './pack.ts';

const van: Hold = { length: 330, width: 178, height: 190 };
const stop = (id: number, goods: string, kg: number): Load['stops'][number] => ({
  ...{ id, goods, kg, size: null, customer: '', town: 'Deira', start: id, stage: 'assigned' },
});
const day = [stop(1, '8 cartons', 160), stop(2, '2 pallets tile', 640), stop(3, '3 cartons', 38)];

test('everything goes in, and nothing stands in the way of an earlier stop', () => {
  const pieces = piecesOf(day);
  assert.equal(pieces.length, 13);
  const { placed, left } = pack(pieces, van);
  assert.deepEqual([placed.length, left.length], [13, 0]);
  for (const p of placed) {
    const others = placed.filter((o) => o !== p);
    assert.ok(fits(p, others, van), p.key);
    assert.deepEqual(inTheWay(p, others), [], p.key);
  }
  // The last stop starts at the cab, and the pallets of the second stand on the floor.
  assert.ok(placed.filter((p) => p.stop === 3).every((p) => p.x === 0));
  assert.ok(placed.filter((p) => p.stop === 2).every((p) => p.y === 0));
});

test('what does not fit stays on the dock', () => {
  const { placed, left } = pack(piecesOf([stop(1, '9 pallets paper', 2700)]), van);
  assert.ok(placed.length >= 4 && left.length >= 1);
  assert.equal(placed.length + left.length, 9);
});

test('a piece moved by hand stays there, unless something else is in that place', () => {
  const pieces = piecesOf(day);
  const spot = { order: 3, n: 0, x: 270, y: 0, z: 0, turned: false };
  const { placed, left } = pack(pieces, van, [spot, { ...spot, order: 1 }]);
  assert.equal(placed.find((p) => p.key === '3-0')?.x, 270);
  assert.equal(placed.length + left.length, 13);
  for (const p of placed)
    assert.ok(
      fits(
        p,
        placed.filter((o) => o !== p),
        van,
      ),
    );
});

test('a piece let go lands on what is below it, and not half in the air', () => {
  const [a, b] = piecesOf([stop(1, '2 cartons', 20)]);
  assert.ok(a && b);
  const down = { ...a, x: 0, y: 0, z: 0, turned: false };
  assert.equal(drop({ ...b, x: 5, y: 99, z: 5, turned: false }, [down], van)?.y, 40);
  assert.equal(drop({ ...b, x: 40, y: 99, z: 0, turned: false }, [down], van), null);
});

test('pieces are carried in from the cab to the door, and never under one that is already there', () => {
  const { placed } = pack(piecesOf(day), van);
  const order = carried(placed);
  assert.equal(order.length, placed.length);
  order.forEach((p, i) => {
    const later = order.slice(i + 1);
    assert.ok(!later.some((o) => o.y + o.height <= p.y && o.x === p.x && o.z === p.z));
    assert.ok(along(p) > 0);
  });
});

test('a full truck is packed quickly', () => {
  const truck = { length: 620, width: 240, height: 240 };
  const began = performance.now();
  pack(piecesOf(Array.from({ length: 8 }, (_, i) => stop(i + 1, '25 cartons', 500))), truck);
  assert.ok(performance.now() - began < 1500);
});

test('a load moved by hand comes back as it was left; a piece taken from below lets the others down', () => {
  const stops = [stop(1, '3 cartons', 30)];
  const tower = [0, 40, 80].map((y, n) => ({ order: 1, n, x: 0, y, z: 0, turned: false }));
  assert.deepEqual(spotsOf(arrange({ stops, spots: tower }, van).placed), tower);
  const { placed, left } = arrange({ stops, spots: tower.slice(1) }, van);
  assert.deepEqual([placed.map((p) => p.y), left.map((p) => p.key)], [[0, 40], ['1-0']]);
});

test('a piece that is turned in a corner moves over as far as it has to', () => {
  const small: Hold = { length: 300, width: 100, height: 60 };
  const [a, b] = piecesOf([
    { ...stop(1, '2 boxes', 20), size: { pieces: 2, length: 80, width: 50, height: 50 } },
  ]);
  assert.ok(a && b);
  const wall = { ...a, x: 0, y: 0, z: 0, turned: false };
  const turned = nearest({ ...b, x: 0, y: 0, z: 50, turned: true }, [wall], small);
  assert.deepEqual([turned?.x, turned?.z], [80, 20]);
});
