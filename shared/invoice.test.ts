import assert from 'node:assert/strict';
import { test } from 'node:test';
import { totalOf, VAT, vatOf } from './invoice.ts';

test('VAT is exact to the fils, and the lines add up to the total', () => {
  assert.equal(vatOf(27, VAT), 135); // AED 1.35
  assert.equal(totalOf(27, VAT), 2835);
  assert.equal(totalOf(27, 0), 2700);
  const lines = [27, 33, 41];
  assert.equal(
    lines.reduce((n, fee) => n + totalOf(fee, VAT), 0),
    totalOf(101, VAT),
  );
});
