import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, DOUBLE_P, Game, RULES, createRng, rollDice, rollSingle } from '../sim/engine.js';
import { botAgent, OPPONENTS } from '../sim/agents.js';

test('sim: data game lengkap (48 petak, 12 provinsi, dek 56/36/14/10)', () => {
  assert.equal(RULES.tiles.length, 48);
  assert.equal(RULES.provinces.length, 12);
  const decks = {};
  for (const c of CARDS) decks[c.deck] = (decks[c.deck] ?? 0) + 1;
  assert.deepEqual(decks, { takdir: 56, musibah: 36, krisis: 14, simpanan: 10 });
});

test('sim: peluang kembar per zona sesuai game (±1%)', () => {
  const rng = createRng(7);
  for (const [lv, p] of Object.entries(DOUBLE_P)) {
    let d = 0;
    const n = 60_000;
    for (let i = 0; i < n; i++) {
      const [a, b] = rollDice(rng, lv);
      if (a === b) d++;
    }
    assert.ok(Math.abs(d / n - p) < 0.01, `${lv}: ${d / n} vs ${p}`);
  }
  // Dadu tunggal Perfect = maks dua dadu: P(1) = 1/36.
  let ones = 0;
  for (let i = 0; i < 36_000; i++) if (rollSingle(rng, { level: 'perfect' }) === 1) ones++;
  assert.ok(Math.abs(ones / 36_000 - 1 / 36) < 0.005);
});

test('sim: game bot vs lawan selesai tanpa error policy, untuk semua tingkat', () => {
  for (const difficulty of ['easy', 'medium', 'hard', 'extreme']) {
    const ids = ['me', 'o1', 'o2', 'o3'];
    const agents = { me: botAgent(), o1: OPPONENTS.autopilot(), o2: OPPONENTS.agresif(), o3: OPPONENTS.bot() };
    const g = new Game({ seed: 11, players: ids.map((id) => ({ id })), agents, settings: { difficulty } });
    const r = g.play();
    assert.equal(r.timeout, false, difficulty);
    assert.equal(Object.keys(r.players).length, 4);
    for (const p of Object.values(r.players)) assert.equal(p.stats.errors, 0, `${difficulty}: policy melempar error`);
    // Kekekalan uang tidak diuji (bank tak terbatas), tapi kas pemain tidak boleh NaN.
    for (const p of Object.values(g.s.players)) assert.ok(Number.isFinite(p.cash));
  }
});

test('sim: mode Ronde berhenti tepat di batas ronde', () => {
  const ids = ['me', 'o1'];
  const agents = { me: botAgent(), o1: OPPONENTS.hemat() };
  const r = new Game({
    seed: 3,
    players: ids.map((id) => ({ id })),
    agents,
    settings: { mode: 'rounds', maxRounds: 10 },
  }).play();
  assert.equal(r.rounds, 10);
});
