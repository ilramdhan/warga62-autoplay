import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildView } from '../src/core/state/view.js';
import { createPolicy } from '../src/core/strategy/index.js';
import { normalizeConfig, validateConfig } from '../src/core/config.js';

const NORMAL = { mode: 'normal', accounts: ['A', 'B'], winnerName: 'B' };
const game = (cash) => ({
  round: 3,
  settings: { difficulty: 'medium', mode: 'survival' },
  players: { a: { id: 'a', name: 'A', cash, position: 0 }, b: { id: 'b', name: 'B', cash: 1e6, position: 5 } },
  properties: {},
});
const view = (cash) => buildView(game(cash), 'a', NORMAL);

test('normal: mode & kocok Biasa', () => {
  const p = createPolicy(NORMAL);
  assert.equal(p.mode, 'normal');
  assert.equal(p.rollTarget(view(10e6)), 'biasa');
});

test('normal: beli hanya bila sisa kas ≥ Rp2 jt', () => {
  const p = createPolicy(NORMAL);
  assert.equal(p.shouldBuy(view(3e6), { tile: 1, price: 1e6 }), true);
  assert.equal(p.shouldBuy(view(2.9e6), { tile: 1, price: 1e6 }), false);
  assert.equal(p.shouldBuy(view(50e6), { tile: 0, price: 1 }), false, 'bukan kota');
});

test('normal: bangun hanya bila sisa kas ≥ Rp4 jt', () => {
  const p = createPolicy(NORMAL);
  assert.deepEqual(p.chooseUpgrades(view(4.5e6), [1, 2, 3]), [1, 2]);
});

test('normal: tanpa kolusi (tolak permintaan uang walau dari akun sendiri, tidak meminjamkan, tolak tukar)', () => {
  const p = createPolicy(NORMAL);
  const v = view(50e6);
  assert.equal(p.respondMoneyRequest(v, { fromId: 'b', amount: 10_000 }), false);
  assert.equal(p.lendOffer(v, { borrowerId: 'b', amount: 100_000 }), null);
  assert.equal(p.respondTrade(v, { from: 'b', inTiles: [], outTiles: [], inCash: 1e6, outCash: 0 }), false);
  assert.equal(p.shouldTakeover(v, { tile: 1, price: 1, ownerId: 'b' }), false);
  assert.ok(!p.preRoll(v).some((a) => a.type === 'send'));
});

test('normal: utang = jual, gadai, Pinjol, pinjam, bangkrut; terima bunga terendah', () => {
  const p = createPolicy(NORMAL);
  const v = view(-1e6);
  const debt = (arg) => p.debtStep(v, { owe: 1e6, canSell: [], canMortgage: [], ...arg });
  assert.deepEqual(debt({ canMortgage: [4], canPinjol: true }), { type: 'mortgage', tile: 4 });
  assert.deepEqual(debt({ canPinjol: true }), { type: 'pinjol' });
  assert.deepEqual(debt({ canLoan: true }), { type: 'requestLoan' });
  assert.deepEqual(debt({}), { type: 'bankrupt' });
  const offers = [
    { lender: 'x', interestPercent: 25 },
    { lender: 'y', interestPercent: 10 },
  ];
  assert.equal(p.acceptLoan(v, { offers }), 'y');
});

test('config: mode normal valid', () => {
  const c = normalizeConfig({ myName: 'B', role: 'guest', mode: 'normal', hostName: '', accounts: [] });
  assert.equal(c.mode, 'normal');
  assert.deepEqual(validateConfig(c), []);
});
