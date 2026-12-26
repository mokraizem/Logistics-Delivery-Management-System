import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAccounts } from './accounts.ts';

test('the accounts file is read by its headings, also with Windows line ends', () => {
  const file =
    'Notes, not an account.\r\n\r\nDriver\r\none@a.test - first-word\r\nWarehouse Manager\r\ntwo@a.test - second\r\nbroken line\r\n';
  assert.deepEqual(readAccounts(file), [
    { role: 'driver', email: 'one@a.test', password: 'first-word' },
    { role: 'warehouse_manager', email: 'two@a.test', password: 'second' },
  ]);
});
