import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ending, type Finished, groups } from './reports.ts';

test('an order is on time until the last minute of its window', () => {
  const o = { stage: 'delivered', to: 720, done: 720.4, hold: null } as const;
  assert.deepEqual(ending(o), { end: 'on_time', late: 0 });
  assert.deepEqual(ending({ ...o, done: 751 }), { end: 'late', late: 31 });
  // The next morning at eight.
  assert.deepEqual(ending({ ...o, done: 1440 + 480 }), { end: 'late', late: 1200 });
  assert.equal(ending({ ...o, stage: 'waiting', done: null })?.end, 'missed');
  assert.equal(ending({ ...o, stage: 'cancelled', done: null }), null);
  assert.equal(ending({ ...o, stage: 'cancelled', done: null, hold: 'refused' })?.end, 'missed');
});

test('groups count every end, the largest first', () => {
  const o = { id: 1, day: '2026-12-01', late: 0, hold: null, by: null } as const;
  const orders: Finished[] = [
    { ...o, town: 'Deira', end: 'late' },
    { ...o, town: 'Mirdif', end: 'on_time' },
    { ...o, town: 'Mirdif', end: 'missed' },
  ];
  assert.deepEqual(
    groups(orders, (o) => o.town),
    [
      ['Mirdif', { on_time: 1, late: 0, missed: 1 }],
      ['Deira', { on_time: 0, late: 1, missed: 0 }],
    ],
  );
  assert.deepEqual(
    groups(orders, (o) => o.by),
    [],
  );
});
