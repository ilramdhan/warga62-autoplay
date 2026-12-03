import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handlers } from '../src/core/handlers/index.js';
import {
  tileIndexFromText,
  keepCardIdFromText,
  tollStepsFromText,
  percentFromText,
  nameFromTitle,
  roomOptionLabels,
  actsAsHost,
  selectInvitees,
  otherAccounts,
  roomMaxPlayers,
} from '../src/core/handlers/util.js';
import { matchLabel, norm } from '../src/core/dom/query.js';
import { createLogger } from '../src/core/log.js';

test('daftar handler: terurut, id unik, bentuk benar', () => {
  const ids = handlers.map((h) => h.id);
  assert.equal(new Set(ids).size, ids.length);
  const prios = handlers.map((h) => h.priority);
  assert.deepEqual(
    prios,
    [...prios].sort((a, b) => a - b),
  );
  assert.equal(new Set(prios).size, prios.length, 'priority unik');
  for (const h of handlers) {
    assert.ok(['home', 'lobby', 'game', 'any'].includes(h.scope), h.id);
    assert.equal(typeof h.detect, 'function', h.id);
    assert.equal(typeof h.run, 'function', h.id);
  }
});

test('matchLabel: string, regex, fungsi', () => {
  const t = norm('  Tidak   Beli ');
  assert.equal(t, 'tidak beli');
  assert.ok(matchLabel('Tidak beli', t));
  assert.ok(!matchLabel('beli', t));
  assert.ok(matchLabel(/^tidak/, t));
  assert.ok(matchLabel((x) => x.endsWith('beli'), t));
  const g = /^a/g;
  assert.ok(matchLabel(g, 'abc') && matchLabel(g, 'abc'));
});

test('tileIndexFromText: kota, gerbang tol, batas kata', () => {
  assert.equal(tileIndexFromText('Bangun di Banda Aceh'), 1);
  assert.equal(tileIndexFromText('kota yogyakarta'), 23);
  assert.equal(tileIndexFromText('Jakarta Pusat Rp1 jt'), 47);
  assert.equal(tileIndexFromText('Gerbang Tol Timur 3 petak ke depan', ['toll']), 44);
  assert.equal(tileIndexFromText('Gerbang Tol Timur'), null);
  assert.equal(tileIndexFromText('dependen'), null);
  assert.equal(tileIndexFromText(''), null);
  // Label asli game menempelkan provinsi tanpa spasi (log runner Des 2026).
  assert.equal(tileIndexFromText('banda acehaceh · tanah kavling · dirty mind'), 1);
  assert.equal(tileIndexFromText('LhokseumaweAceh · Tanah → Rumah Rp250 rb'), 2);
  assert.equal(tileIndexFromText('jakarta timurdki jakarta · tanah kavling'), 45);
  assert.equal(tileIndexFromText('padangsumbar · digadai'), 9);
});

test('keepCardIdFromText', () => {
  assert.equal(keepCardIdFromText('Pakai Pengacara Kenalan'), 'pengacara');
  assert.equal(keepCardIdFromText('pakai orang dalam: batalkan perkara'), 'orang-dalam');
  assert.equal(keepCardIdFromText('Flash Sale: beli Rp900 rb'), 'flash-sale');
  assert.equal(keepCardIdFromText('Pakai Restu Ibu'), 'restu-ibu');
  assert.equal(keepCardIdFromText('Tidak usah'), null);
});

test('parser teks kecil', () => {
  assert.equal(tollStepsFromText('Gerbang Tol Barat 4 petak ke depan'), 4);
  assert.equal(tollStepsFromText('x'), null);
  assert.equal(percentFromText('Terima 25%'), 25);
  assert.equal(nameFromTitle('JULE mengajak mabar', 'mabar'), 'JULE');
  assert.equal(nameFromTitle('ilramdhan.dev minta uang', 'minta'), 'ilramdhan.dev');
  assert.equal(nameFromTitle('Kirim / minta uang', 'minta'), null);
});

test('roomOptionLabels: akses tak dikenal dipaksa privat, publik dihormati', () => {
  assert.equal(roomOptionLabels({ access: 'publik' })[0].label, 'Publik');
  const labels = roomOptionLabels({
    access: 'umum',
    mode: 'survival',
    difficulty: 'inflasi',
    startingCash: 15,
    maxPlayers: 8,
    map: 'ibu-kota-baru',
    awards: false,
  });
  const by = Object.fromEntries(labels.map((l) => [l.key, l.label]));
  assert.equal(by.access, 'Privat');
  assert.equal(by.difficulty, 'Inflasi');
  assert.equal(by.startingCash, 'Rp15 jt');
  assert.equal(by.maxPlayers, '8 orang');
  assert.equal(by.map, 'Ibu Kota Baru');
  assert.equal(by.awards, 'Lewati');
  assert.equal(roomOptionLabels({ access: 'teman' })[0].label, 'Teman');
});

test('createLogger: emit event log, debug hanya bila aktif', () => {
  const out = [];
  const log = createLogger((e) => out.push(e), { debug: false });
  log.info('a');
  log.debug('b');
  log.setDebug(true);
  log.debug('c');
  log.warn('d');
  assert.deepEqual(
    out.map((e) => [e.type, e.level, e.msg]),
    [
      ['log', 'info', 'a'],
      ['log', 'debug', 'c'],
      ['log', 'warn', 'd'],
    ],
  );
  assert.equal(typeof out[0].ts, 'number');
});

test('selectInvitees: hanya roster yang belum hadir, tamu tidak pernah melebihi maks. pemain - 1', () => {
  // Room 4 kursi, saya sendirian: maks 3 tamu.
  assert.deepEqual(selectInvitees({ missing: ['a', 'b', 'c', 'd'], count: 1, maxPlayers: 4 }), {
    invite: ['a', 'b', 'c'],
    skipped: ['d'],
  });
  // 1 tamu sudah hadir, 1 sudah "Terundang": sisa 1 kursi.
  assert.deepEqual(selectInvitees({ missing: ['b', 'c', 'd'], pending: ['B'], count: 2, maxPlayers: 4 }), {
    invite: ['c'],
    skipped: ['d'],
  });
  assert.deepEqual(selectInvitees({ missing: ['x'], count: 4, maxPlayers: 4 }).invite, []);
  assert.deepEqual(selectInvitees({ missing: [], count: 1, maxPlayers: 8 }).invite, []);
});

test('otherAccounts memakai roster (bukan semua akun dikenal); roomMaxPlayers memakai roomPreset', () => {
  const cfg = { myName: 'H', accounts: ['H', 'a', 'basi1', 'basi2'], roster: ['H', 'a'] };
  assert.deepEqual(otherAccounts(cfg), ['a']);
  assert.deepEqual(otherAccounts({ myName: 'H', accounts: ['H', 'z'] }), ['z'], 'config lama tanpa roster');
  assert.equal(roomMaxPlayers({ room: { maxPlayers: 4 }, roomPreset: { maxPlayers: 6 } }), 6);
  assert.equal(roomMaxPlayers({ room: { maxPlayers: 4 } }), 4);
});

test('roomOptionLabels: Tempo & Tingkat kesulitan diberi legend (label Santai/Normal ganda)', () => {
  const by = Object.fromEntries(
    roomOptionLabels({ access: 'teman', tempo: 'kilat', difficulty: 'santai', mode: 'ronde', rounds: 20 }).map((l) => [
      l.key,
      l,
    ]),
  );
  assert.deepEqual([by.tempo.label, by.tempo.legend], ['Kilat', 'Tempo']);
  assert.deepEqual([by.difficulty.label, by.difficulty.legend], ['Santai', 'Tingkat kesulitan']);
  assert.equal(by.rounds.label, '20 ronde');
});

test('actsAsHost: host selalu; guest hanya bila autoStart & tombol host terlihat', () => {
  const ctx = (role, autoStart, btn) => ({ cfg: { role, autoStart }, dom: { findButton: () => btn } });
  assert.equal(actsAsHost(ctx('host', false, null)), true);
  assert.equal(actsAsHost(ctx('guest', true, null)), false);
  assert.equal(actsAsHost(ctx('guest', false, {})), false);
  assert.equal(actsAsHost(ctx('guest', true, {})), true);
});
