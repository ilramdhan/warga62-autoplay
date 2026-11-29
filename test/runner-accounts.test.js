import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountModes, editConfig, planRun } from '../src/runner/accounts.js';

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

test('accountModes per akun mengalahkan smartAccounts dan mode dasar', () => {
  const m = accountModes({ ...raw, smartAccounts: ['c'], accountModes: { a: 'normal', c: 'grind' } }, 'grind');
  assert.deepEqual(m, { a: 'normal', b: 'grind', c: 'grind' });
  assert.throws(() => accountModes({ ...raw, accountModes: { b: 'arena' } }, 'grind'), /Pemenang "b"/);
  assert.throws(() => accountModes({ ...raw, accountModes: { x: 'grind' } }, 'grind'), /di luar accounts: x/);
});

const cfg = { ...raw, hostName: 'a', mode: 'grind', headless: true, extra: 1, room: { access: 'privat', map: 'acak' } };
const form = (over = {}) => ({
  modes: { a: 'arena', b: 'grind', c: 'grind' },
  hostName: 'a',
  winnerName: 'b',
  ...over,
});

test('editConfig: mode terbanyak + smartAccounts, field lain dipertahankan', () => {
  const { config, errors } = editConfig(
    cfg,
    form({ room: { mode: 'ronde', rounds: 20 }, timing: { minStartPlayers: 3 } }),
  );
  assert.deepEqual(errors, []);
  assert.equal(config.mode, 'grind');
  assert.deepEqual(config.smartAccounts, ['a']);
  assert.deepEqual(config.accountModes, { a: 'arena', b: 'grind', c: 'grind' });
  assert.deepEqual(config.room, { access: 'privat', map: 'acak', mode: 'ronde', rounds: 20 });
  assert.equal(config.timing.minStartPlayers, 3);
  assert.equal(config.extra, 1);
  assert.equal(config.headless, true);
  assert.deepEqual(planRun(config).modes, config.accountModes);
});

test('editConfig: tolak publik, host di luar accounts, pemenang non-grind, nilai asing', () => {
  assert.match(editConfig(cfg, form({ room: { access: 'publik' } })).errors[0], /Privat atau Teman/);
  assert.match(editConfig(cfg, form({ hostName: 'x' })).errors[0], /hostName/);
  assert.match(editConfig(cfg, form({ winnerName: 'a' })).errors[0], /Pemenang "a"/);
  assert.match(editConfig(cfg, form({ room: { seed: 1 } })).errors[0], /tidak bisa diubah/);
  assert.match(editConfig(cfg, form({ modes: { a: 'arena' } })).errors[0], /setiap akun/);
  assert.match(editConfig(cfg, form({ timing: { minStartPlayers: 4 } })).errors.join(), /melebihi/);
  assert.equal(editConfig(cfg, form({ room: { access: 'publik' } })).config, undefined);
});
