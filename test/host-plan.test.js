import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, validateConfig } from '../src/core/config.js';
import { accountPatch, normName, planGame, versusNegara } from '../src/core/host-plan.js';
import { accountConfig, editConfig, planRun } from '../src/runner/accounts.js';
import { beatNegaraStats, pickAchieve } from '../src/runner/dashboard.js';

const base = { accounts: ['a', 'b', 'c'], hostName: 'a', winnerName: 'b', mode: 'arena' };

test('config: mode achieve butuh target di daftar akun; achieveRole per akun', () => {
  assert.match(validateConfig(normalizeConfig({ ...base, myName: 'a', mode: 'achieve' })).join(), /Akun target/);
  // Seperti winnerName, target selalu ikut main (masuk roster); config mentah tanpa target di daftar ditolak.
  assert.ok(normalizeConfig({ ...base, myName: 'a', mode: 'achieve', achieveTarget: 'zz' }).roster.includes('zz'));
  const bad = { ...normalizeConfig({ ...base, myName: 'a' }), mode: 'achieve', achieveTarget: 'zz' };
  assert.match(validateConfig(bad).join(), /tidak ada di daftar/);
  const ok = normalizeConfig({ ...base, myName: 'a', mode: 'achieve', achieveTarget: 'B' });
  assert.deepEqual(validateConfig(ok), []);
  assert.equal(ok.achieveRole, 'support');
  assert.equal(normalizeConfig({ ...base, myName: 'b', mode: 'achieve', achieveTarget: 'b' }).achieveRole, 'main');
  assert.equal(normalizeConfig({ ...base, myName: 'a' }).achieveRole, null);
});

test('config: beatNegara hanya akun arena, peluang dijepit 0..1', () => {
  assert.equal(normalizeConfig({ beatNegaraChance: 7 }).beatNegaraChance, 1);
  assert.equal(normalizeConfig({}).beatNegaraChance, 0.35);
  assert.equal(normalizeConfig({ ...base, myName: 'a', beatNegara: true }).beatNegara, true);
  assert.equal(normalizeConfig({ ...base, mode: 'grind', myName: 'a', beatNegara: true }).beatNegara, false);
  const grind = normalizeConfig({ ...base, mode: 'grind', myName: 'a', beatNegaraAccount: 'a' });
  assert.match(validateConfig(grind).join(), /Arena pintar/);
});

test('runner planRun: target harus achieve & ikut main, beatNegaraAccount harus arena', () => {
  const raw = { ...base, accountModes: { a: 'achieve', b: 'achieve', c: 'arena' }, achieveTarget: 'b' };
  const { modes, shared } = planRun(raw);
  assert.equal(accountConfig(shared, 'b', modes.b).achieveRole, 'main');
  assert.equal(accountConfig(shared, 'a', modes.a).achieveRole, 'support');
  assert.throws(() => planRun({ ...raw, achieveTarget: 'c' }), /harus bermode Kejar Pencapaian/);
  assert.throws(() => planRun({ ...raw, beatNegaraAccount: 'a' }), /Arena pintar/);
  assert.doesNotThrow(() => planRun({ ...raw, beatNegaraAccount: 'c' }));
  // Dashboard: ganti hanya target tanpa `modes` (mode per akun dipertahankan).
  const { config, errors } = editConfig({ ...raw, achieveTarget: 'b' }, { achieveTarget: 'a' });
  assert.deepEqual(errors, []);
  assert.equal(config.achieveTarget, 'a');
  assert.match(editConfig(raw, { beatNegaraChance: 2 }).errors.join(), /0 sampai 1/);
  assert.equal(pickAchieve({ achieveTarget: 'a', room: { access: 'publik' } }).room, undefined);
});

test('planGame: undian beatNegara per game & rencana achieve dari profil target', () => {
  const cfg = normalizeConfig({ ...base, myName: 'a', beatNegaraAccount: 'c', beatNegaraChance: 0.35 });
  const modes = { a: 'achieve', b: 'achieve', c: 'arena' };
  assert.equal(planGame({ cfg, modes, rand: () => 0.2 }).beatNegara, 'c');
  assert.equal(planGame({ cfg, modes, rand: () => 0.5 }).beatNegara, null);
  // Akun bukan arena tidak pernah diundi.
  assert.equal(planGame({ cfg, modes: { ...modes, c: 'grind' }, rand: () => 0 }).beatNegara, null);
  const plan = planGame({ cfg: { ...cfg, achieveTarget: 'b' }, modes, rand: () => 0.2, gameIndex: 1 });
  assert.equal(plan.achieveTarget, 'b');
  assert.ok(plan.achievePlan, 'rencana achieve dibuat');
  assert.ok(plan.achievePlan.flags.main && plan.achievePlan.flags.support);
  const pc = accountPatch(plan, 'c', 'arena');
  assert.deepEqual(pc, { achievePlan: null, beatNegara: true, feedRound: 5 });
  const pb = accountPatch(plan, 'b', 'achieve');
  assert.equal(pb.beatNegara, false);
  assert.equal(pb.achieveTarget, 'b');
  // Bot: achievePlan dinormalisasi, flags {main, support} sampai ke config.
  const n = normalizeConfig({ ...base, myName: 'b', mode: 'achieve', achieveTarget: 'b', ...pb });
  assert.deepEqual(Object.keys(n.achievePlan.flags), ['main', 'support']);
});

test('versusNegara: nama Negara homoglyph, fallback Kas Negara', () => {
  assert.equal(normName('Nеgаrа'), 'negara'); // е, а Cyrillic
  const ev = {
    ranking: [{ id: 's', name: 'Nеgаrа' }, 'p1', 'p2'],
    standings: [
      { id: 'p1', name: 'JULE', netWorth: 5 },
      { id: 'p2', name: 'x', netWorth: 1 },
    ],
  };
  assert.deepEqual(versusNegara(ev, 'jule'), { rank: 2, negaraRank: 1, above: false });
  const ev2 = { ranking: ['p1', 'p2'], standings: ev.standings, treasury: 3 };
  assert.equal(versusNegara(ev2, 'JULE').above, true);
  assert.equal(versusNegara(ev2, 'x').above, false);
  const stats = beatNegaraStats([
    { type: 'game_over', nick: 'JULE', round: 1, ...ev2, beatNegara: true },
    { type: 'game_over', nick: 'JULE', round: 1, ...ev2, beatNegara: true }, // ganda
    { type: 'game_over', nick: 'JULE', round: 2, ...ev },
  ]);
  assert.deepEqual(stats.JULE, { games: 2, judged: 2, above: 1, active: { games: 1, judged: 1, above: 1 } });
});

test('planGame: maxPlayers rencana achieve tidak lebih kecil dari room.maxPlayers (roster campur mode)', () => {
  const roster = ['A', 'B', 'C', 'D', 'E', 'F'];
  const cfg = { roster, accounts: roster, achieveTarget: 'A', mode: 'achieve', room: { maxPlayers: 8 } };
  const modes = { C: 'arena', D: 'arena', E: 'arena', F: 'arena' };
  assert.equal(planGame({ cfg, modes, gameIndex: 0 }).achievePlan.room.maxPlayers, 8);
});
