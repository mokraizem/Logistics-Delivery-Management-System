import assert from 'node:assert/strict';
import { test } from 'node:test';
import { text } from './text.ts';

test('a reason from the list is shown in the language of the reader, other words stay', () => {
  assert.equal(text.en.hold('damaged. Two boxes'), 'Goods are damaged. Two boxes');
  assert.equal(text.ar.hold('refused'), 'رفضه العميل');
  assert.equal(text.en.hold('refused by the gate'), 'refused by the gate');
});
