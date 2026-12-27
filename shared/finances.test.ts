import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feeOf } from './finances.ts';

test('a delivery costs the start price, and more for every 10 kg begun after the first ones', () => {
  const prices = { start: 25, kg: 50, more: 2 };
  assert.deepEqual(
    [1, 50, 51, 60, 61, 500].map((kg) => feeOf(prices, kg)),
    [25, 25, 27, 27, 29, 115],
  );
});
