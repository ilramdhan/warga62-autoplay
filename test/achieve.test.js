import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS } from '../src/core/data/achievements.js';
import { createPolicy, planAchieveRun, achieveFlagsFor } from '../src/core/strategy/index.js';
import { buildView } from '../src/core/state/view.js';

const ACCS = ['UTAMA', 's1', 's2', 's3'];
const run = (done, gameIndex = 0, accounts = ACCS) => planAchieveRun({ done, gameIndex, accounts, target: 'UTAMA' });
const auto = ACHIEVEMENTS.filter((a) => a.automatable !== 'manual').map((a) => a.id);

function game(over = {}) {
  return {
    phase: 'pre_roll',
    round: 3,
    settings: { difficulty: 'medium', mode: 'survival' },
    players: {
      m: { id: 'm', name: 'UTAMA', cash: 8_000_000, position: 0 },
      a: { id: 'a', name: 's1', cash: 3_000_000, position: 10 },
      b: { id: 'b', name: 's2', cash: 2_000_000, position: 20 },
    },
    properties: {},
    ...over,
  };
}
const viewFor = (me, cfg, over) => buildView(game(over), me, { ...cfg, mode: 'achieve' });

test('setiap pencapaian punya peta flag main/support', () => {
  for (const a of ACHIEVEMENTS) {
    const f = achieveFlagsFor(a);
    assert.ok(f.main && f.support, a.id);
  }
  assert.equal(achieveFlagsFor(ACHIEVEMENTS.find((a) => a.id === 'nasabah-prioritas')).main.wantPinjol, true);
  assert.deepEqual(achieveFlagsFor(ACHIEVEMENTS.find((a) => a.id === 'tuan-tanah-ibu-kota')).main.wantProvinces, [
    'dki',
  ]);
});

test('planner hanya memilih yang belum selesai, deterministik, manual dilaporkan', () => {
  const r = run([]);
  assert.deepEqual(r, run([]));
  assert.ok(r.focus.length > 0);
  assert.deepEqual(r.manual.sort(), ['nambah-relasi', 'rebut-dadu-developer', 'tim-sukses']);
  assert.equal(r.room.access, 'privat');
  const done = auto.filter((id) => id !== 'imb-menyusul');
  const one = run(new Set(done), 7);
  assert.deepEqual(one.focus, ['imb-menyusul']);
  assert.equal(one.flags.main.wantElit, true);
  // format profil {id, done} juga diterima
  assert.deepEqual(
    run(
      done.map((id) => ({ id, done: true })),
      7,
    ).focus,
    ['imb-menyusul'],
  );
  assert.deepEqual(run(auto).focus, []);
});

test('rotasi gameIndex: target macet tidak memblokir, peta Turis Domestik berputar', () => {
  const firsts = new Set([0, 1, 2, 3, 4, 5].map((i) => run([], i).focus[0]));
  assert.ok(firsts.size >= 4);
  const maps = [0, 1, 2, 3].map((i) => run(['rakyat-terbaik'], i).room.map);
  assert.deepEqual([...maps].sort(), ['desa-sawah', 'ibu-kota-baru', 'kota-banjir', 'pulau']);
});

test('juara 2 -> mode ronde ≥ 10 dan support tahan bangkrut', () => {
  const r = run([]);
  assert.equal(r.focus[0], 'rakyat-terbaik');
  assert.equal(r.room.mode, 'ronde');
  assert.ok(r.room.rounds >= 10);
  assert.equal(r.flags.support.holdBankruptUntilRound, 10);
});

test('main harus bangkrut: game terpisah dari target lain, support tidak menyuap', () => {
  const done = auto.filter(
    (id) => !['bangkrut-sebelum-gajian', 'selamat-datang-di-realita', 'imb-menyusul'].includes(id),
  );
  const plans = [0, 1, 2].map((i) => run(done, i));
  const bk = plans.find((p) => p.focus.includes('bangkrut-sebelum-gajian'));
  assert.ok(bk);
  assert.ok(!bk.focus.includes('imb-menyusul'));
  assert.equal(bk.flags.main.selfBankrupt, true);
  assert.equal(bk.flags.support.noFeed, true);
});

test('policy main ≈ pemenang, support ≈ feeder', () => {
  const flags = { main: {}, support: { holdBankruptUntilRound: 0 } };
  const base = { accounts: ACCS, achieveTarget: 'UTAMA', policyFlags: flags };
  const sup = createPolicy({ ...base, mode: 'achieve', achieveRole: 'support', myName: 's1' });
  assert.equal(sup.mode, 'achieve');
  assert.deepEqual(sup.preRoll(viewFor('a', base)), [{ type: 'send', to: 'UTAMA', amount: 3_000_000 }]);
  assert.equal(sup.respondMoneyRequest(viewFor('a', base), { fromId: 'm' }), true);
  assert.equal(sup.shouldBuy(viewFor('a', base), { tile: 1, price: 600_000 }), false);
  const main = createPolicy({ ...base, mode: 'achieve', achieveRole: 'main', myName: 'UTAMA' });
  assert.equal(main.respondMoneyRequest(viewFor('m', base), { fromId: 'a' }), false);
  assert.equal(main.lendOffer(viewFor('m', base), { borrowerId: 'a', amount: 500_000 }), null);
  const lend = { ...base, policyFlags: { main: { lendInterest: 50 } } };
  const lender = createPolicy({ ...lend, mode: 'achieve', achieveRole: 'main', myName: 'UTAMA' });
  assert.equal(lender.lendOffer(viewFor('m', lend), { borrowerId: 'a', amount: 500_000 }), 50);
});

test('policy main selfBankrupt: kirim kas ke support; support main sendiri', () => {
  const base = {
    accounts: ACCS,
    achieveTarget: 'UTAMA',
    policyFlags: { main: { selfBankrupt: true }, support: { noFeed: true } },
  };
  const main = createPolicy({ ...base, mode: 'achieve', achieveRole: 'main', myName: 'UTAMA' });
  assert.deepEqual(main.preRoll(viewFor('m', base)), [{ type: 'send', to: 's1', amount: 8_000_000 }]);
  assert.equal(main.debtStep(viewFor('m', base), {}).type, 'bankrupt');
  const sup = createPolicy({ ...base, mode: 'achieve', achieveRole: 'support', myName: 's1' });
  assert.ok(!sup.preRoll(viewFor('a', base)).some((x) => x.type === 'send'));
});

test('policy main sendToSupport & kartu/lapas flags', () => {
  const base = {
    accounts: ACCS,
    achieveTarget: 'UTAMA',
    policyFlags: { main: { sendToSupport: true, rollTarget: 'cupu' } },
  };
  const main = createPolicy({ ...base, mode: 'achieve', achieveRole: 'main', myName: 'UTAMA' });
  assert.ok(main.preRoll(viewFor('m', base, { round: 1 })).some((x) => x.type === 'send' && x.to === 's1'));
  assert.ok(!main.preRoll(viewFor('m', base, { round: 5 })).some((x) => x.type === 'send'));
  assert.equal(main.rollTarget(viewFor('m', base)), 'cupu');
  assert.doesNotThrow(() => main.preRoll(null));
});

test('Sultan Semalam: game sendiri, utama timbun kas ≥ 20 jt lalu kirim semua & bangkrut', () => {
  const done = auto.filter((id) => !['rahasia-kaya-mendadak', 'imb-menyusul'].includes(id));
  const plan = [0, 1, 2].map((i) => run(done, i)).find((p) => p.focus.includes('rahasia-kaya-mendadak'));
  assert.ok(plan);
  assert.ok(!plan.focus.includes('imb-menyusul'));
  assert.equal(plan.flags.main.hoardCash, 20_000_000);
  assert.equal(plan.flags.main.selfBankrupt, true);
  assert.ok(!plan.flags.support.noFeed);

  const base = { accounts: ACCS, achieveTarget: 'UTAMA', policyFlags: plan.flags };
  const main = createPolicy({ ...base, mode: 'achieve', achieveRole: 'main', myName: 'UTAMA' });
  const sup = createPolicy({ ...base, mode: 'achieve', achieveRole: 'support', myName: 's1' });
  // Fase timbun: utama tidak beli/bangun/kirim, support menyuap utama.
  assert.equal(main.shouldBuy(viewFor('m', base), { tile: 1, price: 600_000 }), false);
  assert.deepEqual(main.chooseUpgrades(viewFor('m', base), [1]), []);
  assert.ok(!main.preRoll(viewFor('m', base)).some((x) => x.type === 'send'));
  assert.ok(sup.preRoll(viewFor('a', base)).some((x) => x.type === 'send' && x.to === 'UTAMA'));
  // Kas utama menyentuh 20 jt: utama kirim semua ke support & memilih bangkrut; support berhenti menyuap.
  const rich = { players: { ...game().players, m: { id: 'm', name: 'UTAMA', cash: 20_000_000, position: 0 } } };
  assert.ok(!sup.preRoll(viewFor('a', base, rich)).some((x) => x.type === 'send'));
  assert.deepEqual(main.preRoll(viewFor('m', base, rich)), [{ type: 'send', to: 's1', amount: 20_000_000 }]);
  // Puncak kas diingat: setelah kas habis tetap mode bangkrut.
  assert.equal(main.debtStep(viewFor('m', base, { round: 4 }), {}).type, 'bankrupt');
});

test('Dikejar Debt Collector: utama ambil Pinjol lalu bangkrut tanpa melunasi', () => {
  const f = achieveFlagsFor(ACHIEVEMENTS.find((a) => a.id === 'rahasia-utang-setia'));
  const base = { accounts: ACCS, achieveTarget: 'UTAMA', policyFlags: f };
  const main = createPolicy({ ...base, mode: 'achieve', achieveRole: 'main', myName: 'UTAMA' });
  assert.equal(main.debtStep(viewFor('m', base), { canPinjol: true }).type, 'pinjol');
  assert.equal(main.debtStep(viewFor('m', base), { canPinjol: false }).type, 'bankrupt');
});

test('Transfer Tanpa Kembali: utama kirim separuh kas di awal', () => {
  const base = { accounts: ACCS, achieveTarget: 'UTAMA', policyFlags: { main: { sendToSupport: true } } };
  const main = createPolicy({ ...base, mode: 'achieve', achieveRole: 'main', myName: 'UTAMA' });
  assert.ok(main.preRoll(viewFor('m', base, { round: 1 })).some((x) => x.type === 'send' && x.amount === 4_000_000));
});
