import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextSpot, type Parcel, placeOf } from './warehouse.ts';

const parcel = (more: Partial<Parcel>): Parcel => ({
  ...{ id: 1, name: 'Lamps', count: 4, warehouse: 'w', origin: null, order: null },
  ...{ step: 'coming', shelf: null, day: '2026-12-26', at: 600 },
  ...more,
});

test('one step on: to the first free shelf, or straight to the dock when a driver waits for it', () => {
  const full = Array.from({ length: 12 }, (_, i) => parcel({ step: 'shelf', shelf: `A${i + 1}` }));
  const here = parcel({ step: 'arrived' });
  assert.equal(nextSpot(parcel({}), [], 1)?.step, 'arrived');
  assert.equal(nextSpot(here, full.slice(0, 3), 1)?.shelf, 'A4');
  assert.equal(nextSpot(here, full, 1), null);
  assert.equal(nextSpot(here, full, 1, 'assigned')?.step, 'ready');
  assert.equal(nextSpot(parcel({ step: 'ready' }), [], 1, 'waiting'), null);
  assert.equal(nextSpot(parcel({ step: 'ready' }), [], 1, 'assigned')?.step, 'sent');
});

test('goods of a trip that failed are on their way back', () => {
  const sent = parcel({ step: 'sent' });
  assert.equal(placeOf(sent, 'assigned'), 'loaded');
  assert.equal(placeOf(sent, 'moving'), 'gone');
  assert.equal(placeOf(sent, 'held'), 'back');
  assert.equal(placeOf({ ...sent, count: 0 }, 'held'), 'gone');
});
