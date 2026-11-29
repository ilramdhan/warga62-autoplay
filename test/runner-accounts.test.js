import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountModes } from '../src/runner/accounts.js';

const raw = { accounts: ['a', 'b', 'c'], winnerName: 'b' };

test('smartAccounts main arena, sisanya mode dasar', () => {
  assert.deepEqual(accountModes({ ...raw, smartAccounts: ['c'] }, 'grind'), { a: 'grind', b: 'grind', c: 'arena' });
  assert.deepEqual(accountModes(raw, 'arena'), { a: 'arena', b: 'arena', c: 'arena' });
});

test('validasi smartAccounts', () => {
  assert.throws(() => accountModes({ ...raw, smartAccounts: ['x'] }, 'grind'), /di luar accounts: x/);
  assert.throws(() => accountModes({ ...raw, smartAccounts: ['b'] }, 'grind'), /Pemenang "b"/);
  assert.throws(() => accountModes({ ...raw, smartAccounts: 'c' }, 'grind'), /array/);
  assert.deepEqual(accountModes({ ...raw, smartAccounts: ['b'] }, 'arena').b, 'arena');
});
