import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ar } from './text.ar.ts';
import { en } from './text.ts';

test('a reason from the list is shown in the language of the reader, other words stay', () => {
  assert.equal(en.hold('damaged. Two boxes'), 'Goods are damaged. Two boxes');
  assert.equal(ar.hold('refused'), 'رفضه العميل');
  assert.equal(en.hold('refused by the gate'), 'refused by the gate');
});
