import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCode, showCode } from './tracking.ts';

test('a code is read the way people type it', () => {
  assert.equal(readCode(' 7f3a-92c1 b04e'), '7F3A92C1B04E');
  assert.equal(readCode('48216'), null);
  assert.equal(readCode('7F3A-92C1-B04G'), null);
  assert.equal(readCode(showCode('7F3A92C1B04E')), '7F3A92C1B04E');
  assert.equal(showCode('7F3A92C1B04E'), '7F3A-92C1-B04E');
});
