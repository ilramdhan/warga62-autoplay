import test from 'node:test';
import assert from 'node:assert/strict';
import { accountPatch, planGame, FEED_ROUND_MIN, FEED_ROUND_MAX } from '../src/core/host-plan.js';
import { createBot } from '../src/core/index.js';
import { feederHolds } from '../src/core/engine.js';

test('planGame: ronde feed/bangkrut diundi per akun dalam 5..8', () => {
  const cfg = { accounts: ['A', 'b'], roster: ['A', 'b'] };
  for (const r of [0, 0.5, 0.9999]) {
    const plan = planGame({ cfg, rand: () => r });
    for (const n of ['A', 'b']) {
      const v = accountPatch(plan, n, 'grind').feedRound;
      assert.ok(v >= FEED_ROUND_MIN && v <= FEED_ROUND_MAX, `${n}=${v}`);
    }
  }
  assert.equal(accountPatch(planGame({ cfg, rand: () => 0.9999 }), 'a', 'grind').feedRound, FEED_ROUND_MAX);
});

test('feeder grind/achieve menahan bangkrut minimal ronde 5, Juara 2 tidak diturunkan', () => {
  const base = { accounts: ['w', 'f'], myName: 'f', winnerName: 'w', mode: 'grind' };
  const flags = (c) => createBot(c, null).getConfig().policyFlags;
  assert.equal(flags(base).feeder.holdBankruptUntilRound, 5);
  assert.equal(flags({ ...base, feedRound: 7 }).feeder.holdBankruptUntilRound, 7);
  const ach = flags({ ...base, mode: 'achieve', achieveTarget: 'w', feedRound: 6 });
  assert.equal(ach.support.holdBankruptUntilRound, 6);
  assert.equal(flags({ ...base, mode: 'arena' }).feeder, undefined);
});

test('watchdog: feeder tidak pulang dari game sebelum ronde feed', () => {
  assert.equal(feederHolds({ mode: 'grind', feedRound: 6 }, { round: 5 }), true);
  assert.equal(feederHolds({ mode: 'grind', feedRound: 6 }, { round: 6 }), false);
  assert.equal(feederHolds({ mode: 'achieve' }, { round: 4 }), true);
  assert.equal(feederHolds({ mode: 'arena' }, { round: 1 }), false);
});
