import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountConfig, accountModes, editConfig, planRun } from '../src/runner/accounts.js';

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
  assert.match(editConfig(cfg, form({ hostName: 'x' })).errors[0], /Host harus/);
  assert.match(editConfig(cfg, form({ winnerName: 'a' })).errors[0], /Pemenang "a"/);
  assert.match(editConfig(cfg, form({ room: { seed: 1 } })).errors[0], /tidak bisa diubah/);
  // Akun Kejar kalahkan Negara diganti mode non-Arena: fitur dimatikan, Simpan tetap jalan.
  const bnCfg = {
    ...cfg,
    accountModes: { a: 'arena', b: 'grind', c: 'grind' },
    beatNegaraAccount: 'a',
    winnerName: 'b',
  };
  const off = editConfig(bnCfg, form({ modes: { a: 'normal', b: 'normal', c: 'normal' } }));
  assert.deepEqual(off.errors, []);
  assert.equal(off.config.beatNegaraAccount, '');
  assert.match(off.notes[0], /dimatikan/);
  // Tampilkan jendela browser dari dashboard.
  assert.equal(editConfig(cfg, form({ headless: false })).config.headless, false);
  assert.match(editConfig(cfg, form({ headless: 'ya' })).errors[0], /true\/false/);
  // Form mengirim seluruh room bawaan, termasuk recreateChance.
  assert.equal(editConfig(cfg, form({ room: { recreateChance: 0.3 } })).config.room.recreateChance, 0.3);
  assert.match(editConfig(cfg, form({ room: { recreateChance: 2 } })).errors[0], /0 sampai 1/);
  assert.match(editConfig(cfg, form({ modes: { a: 'arena' } })).errors[0], /setiap akun/);
  assert.match(editConfig(cfg, form({ timing: { minStartPlayers: 9 } })).errors.join(), /2 sampai 8/);
  assert.equal(editConfig(cfg, form({ room: { access: 'publik' } })).config, undefined);
});

test('nick asli dari kartu profil menggantikan label profil (huruf mirip & karakter tak terlihat utuh)', async () => {
  const { withNicks } = await import('../src/runner/accounts.js');
  const { parseNick } = await import('../src/runner/dashboard.js');
  const invisible = 'ㅤ';
  assert.equal(parseNick(['DЕVELOPER', 'Level 12, Pejuang UMR']), 'DЕVELOPER');
  assert.equal(parseNick(['Level 3, Warga']), null);
  const nicks = new Map([
    ['a', 'DЕVELOPER'],
    ['b', invisible],
  ]);
  const cfg = withNicks(
    { myName: 'b', hostName: 'a', winnerName: '', accounts: ['a', 'b', 'c'], roster: ['a', 'b'] },
    nicks,
  );
  assert.deepEqual(cfg, {
    myName: invisible,
    hostName: 'DЕVELOPER',
    winnerName: '',
    accounts: ['DЕVELOPER', invisible, 'c'],
    roster: ['DЕVELOPER', invisible],
  });
  // Nick tak terlihat tetap dikenali sebagai nama utuh (undangan & pengaman pemain asing).
  const { textHasName } = await import('../src/core/handlers/util.js');
  assert.ok(textHasName(`${invisible} Undang`, invisible));
  assert.ok(!textHasName('JULE Undang', invisible));
});

test('roster: hanya akun dicentang yang dijalankan, sisanya tetap dikenal (pengaman)', () => {
  const { config, errors } = editConfig(
    cfg,
    form({ modes: { a: 'arena', b: 'grind', c: 'grind' }, roster: ['b', 'a'] }),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(config.roster, ['a', 'b']); // urutan mengikuti accounts
  const run = planRun(config);
  assert.deepEqual(run.accounts, ['a', 'b']);
  assert.deepEqual(run.shared.accounts, ['a', 'b', 'c']);
  // Bot host sendirian: pemain manual bergabung lewat kode room, mulai saat minStartPlayers hadir.
  const solo = editConfig(cfg, form({ roster: ['a'], timing: { minStartPlayers: 4 } }));
  assert.deepEqual(solo.errors, []);
  assert.equal(accountConfig(planRun(solo.config).shared, 'a', 'grind').role, 'host');
  // Host dimainkan manual (tidak ikut main): bot lain jadi guest.
  const manual = editConfig(cfg, form({ roster: ['b'] }));
  assert.deepEqual(manual.errors, []);
  assert.equal(accountConfig(planRun(manual.config).shared, 'b', 'grind').role, 'guest');
  assert.match(editConfig(cfg, form({ roster: ['a', 'x'] })).errors.join(), /tidak valid/);
  assert.throws(() => planRun({ ...cfg, roster: ['a', 'x'] }), /di luar accounts: x/);
});
