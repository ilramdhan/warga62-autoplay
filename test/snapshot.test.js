import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildView } from '../src/core/state/view.js';
import { buildTable, diffEvents } from '../src/core/state/snapshot.js';
import { sanitizeGame } from '../src/core/state/reader.js';
import { authorized, resolveControl, startDashboard, TOKEN_HEADER } from '../src/runner/dashboard.js';

const game = () =>
  sanitizeGame({
    seed: 42,
    rng: { s: 1 },
    phase: 'pre_roll',
    round: 4,
    currentPlayer: 'b',
    turnOrder: ['a', 'b'],
    stateTreasury: 3_000_000,
    lastRoll: [3, 4],
    settings: { difficulty: 'hard', mode: 'rounds', maxRounds: 15, tempo: 'kilat' },
    players: {
      a: { id: 'a', name: 'JULE', cash: 5_000_000, position: 12, jailTurns: 0, keepCards: ['voucher-tol'] },
      b: { id: 'b', name: 'ilramdhan.dev', cash: 2_000_000, position: 45, afk: true },
    },
    properties: { 1: { owner: 'a', level: 2 }, 46: { owner: 'b', level: 0, mortgaged: true } },
    loans: [{ borrower: 'b', lender: 'a', amount: 1_000_000, interestPercent: 0 }],
    log: ['JULE membeli Banda Aceh', { text: 'Krisis dimulai' }],
  });

test('buildTable: ringkasan meja tanpa seed/rng', () => {
  const g = game();
  const t = buildTable(g, buildView(g, 'a'));
  assert.equal(t.round, 4);
  assert.equal(t.roundsLeft, 12);
  assert.equal(t.gameMode, 'ronde');
  assert.equal(t.difficulty, 'hard');
  assert.equal(t.tempo, 'kilat');
  assert.equal(t.currentPlayer, 'b');
  assert.deepEqual(t.dice, [3, 4]);
  assert.equal(t.treasury, 3_000_000);
  assert.deepEqual(t.tiles, [
    [1, 'a', 2, false],
    [46, 'b', 0, true],
  ]);
  const [a, b] = t.players;
  assert.equal(a.inJail, true);
  assert.deepEqual(a.keepCards, ['Voucher Tol']);
  assert.equal(b.afk, true);
  assert.equal(b.debt, 1_000_000);
  assert.deepEqual(t.events, ['JULE membeli Banda Aceh', 'Krisis dimulai']);
  assert.doesNotMatch(JSON.stringify(t), /seed|rng/i);
});

test('buildTable: input kosong aman', () => {
  assert.equal(buildTable(null, null), null);
  const t = buildTable({}, buildView({}, 'x'));
  assert.deepEqual(t.players, []);
  assert.equal(t.roundsLeft, null);
});

test('dashboard: token & perintah kontrol', () => {
  assert.equal(authorized({ [TOKEN_HEADER]: 'abc' }, 'abc'), true);
  assert.equal(authorized({ [TOKEN_HEADER]: 'abd' }, 'abc'), false);
  assert.equal(authorized({}, 'abc'), false);
  assert.equal(authorized({ [TOKEN_HEADER]: '' }, ''), false);
  const nicks = ['A', 'B'];
  assert.deepEqual(resolveControl('A', 'pause', nicks), [{ nick: 'A', cmd: 'pause' }]);
  assert.deepEqual(resolveControl('semua', 'start', nicks), [{ nick: null, cmd: 'start' }]);
  assert.deepEqual(resolveControl('semua', 'stopBots', nicks), [{ nick: null, cmd: 'stopBots' }]);
  assert.equal(resolveControl('A', 'start', nicks), null);
  assert.equal(resolveControl('semua', 'restart', nicks).length, 2);
  assert.deepEqual(resolveControl('semua', 'stop', nicks), [{ nick: null, cmd: 'stop' }]);
  assert.equal(resolveControl('A', 'stop', nicks), null);
  assert.deepEqual(resolveControl('semua', 'stopAfterGame', nicks), [{ nick: null, cmd: 'stopAfterGame' }]);
  assert.deepEqual(resolveControl('semua', 'cancelStop', nicks), [{ nick: null, cmd: 'cancelStop' }]);
  assert.equal(resolveControl('A', 'stopAfterGame', nicks), null);
  assert.deepEqual(resolveControl('semua', 'applyConfig', nicks), [{ nick: null, cmd: 'applyConfig' }]);
  assert.equal(resolveControl('A', 'applyConfig', nicks), null);
  assert.equal(resolveControl('X', 'pause', nicks), null);
  assert.equal(resolveControl('A', 'buy', nicks), null);
});

test('dashboard: route kontrol menerima perintah camelCase (stopAfterGame, cancelStop)', async () => {
  const got = [];
  const { server, token } = startDashboard({
    port: 0,
    getState: () => ({}),
    getShot: () => null,
    nicks: () => ['A'],
    onControl: (nick, cmd) => got.push(cmd),
  });
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
  const base = `http://127.0.0.1:${server.address().port}/api/control/semua/`;
  try {
    for (const cmd of ['stopAfterGame', 'cancelStop', 'applyConfig']) {
      const r = await fetch(base + cmd, { method: 'POST', headers: { [TOKEN_HEADER]: token } });
      assert.equal(r.status, 200, cmd);
    }
    assert.deepEqual(got, ['stopAfterGame', 'cancelStop', 'applyConfig']);
  } finally {
    server.close();
  }
});

test('dashboard: parseLevel membaca kartu profil, tallyGame menghitung game sesi', async () => {
  const { parseLevel, tallyGame } = await import('../src/runner/dashboard.js');
  assert.deepEqual(parseLevel(['JULE', 'Level 12, Pejuang UMR']), { level: 12, job: 'Pejuang UMR' });
  assert.equal(parseLevel(['JULE']), null);
  assert.equal(parseLevel(null), null);
  const g = { played: 0, wins: 0, rankSum: 0, last: null };
  const ev = { round: 10, ranking: ['p2', 'p1'], standings: [{ id: 'p1', name: 'jule', netWorth: 5 }] };
  tallyGame(g, 'JULE', ev);
  tallyGame(g, 'JULE', ev); // event ganda diabaikan
  assert.equal(g.played, 1);
  assert.equal(g.wins, 0);
  assert.equal(g.last.rank, 2);
  tallyGame(g, 'JULE', { round: 12, ranking: [{ id: 'p1' }], standings: [{ id: 'p1', name: 'JULE' }] });
  assert.equal(g.wins, 1);
  assert.equal(g.rankSum / g.ranked, 1.5);
});

test('dashboard: summarizeHistory menghitung total, per hari, laju game, dan laju level', async () => {
  const { summarizeHistory } = await import('../src/runner/dashboard.js');
  const T = new Date(2026, 11, 1, 10).getTime();
  const MIN = 60_000;
  const go = (ts, round, first) => ({
    nick: 'JULE',
    ts,
    type: 'game_over',
    round,
    ranking: first ? ['a', 'b'] : ['b', 'a'],
    standings: [{ id: 'a', name: 'JULE' }],
  });
  const rows = [
    { nick: 'JULE', ts: T, type: 'level', level: 10 },
    go(T + 20 * MIN, 10, true),
    go(T + 20 * MIN, 10, true), // ganda
    go(T + 40 * MIN, 11, false),
    { nick: 'JULE', ts: T + 60 * MIN, type: 'level', level: 11 },
    go(T + 300 * MIN, 12, true), // jeda > 90 mnt: bukan siklus
  ];
  const h = summarizeHistory(rows, T + 301 * MIN);
  const a = h.byNick.JULE;
  assert.equal(a.played, 3);
  assert.equal(a.wins, 2);
  assert.equal(a.cycleMs, 20 * MIN);
  assert.equal(a.msPerLevel, 60 * MIN);
  assert.equal(a.level, 11);
  assert.equal(a.days[h.today].played, 3);
  assert.equal(summarizeHistory([], 0).since, null);
});

test('buildTable: aset, provinsi, biaya, room, lobby, pemain asing, peringkat akhir', () => {
  const g = { ...game(), phase: 'game_over', settings: { map: 'pulau', awards: true, startingCash: 10_000_000 } };
  const lobby = {
    hostId: 'a',
    players: [
      { id: 'a', name: 'JULE', connected: true },
      { id: 'b', name: 'ilramdhan.dev', connected: false, afk: true },
    ],
  };
  const t = buildTable(g, buildView(g, 'a'), { lobby, accounts: ['jule'] });
  assert.ok(t.players[0].assetValue > 0);
  assert.ok(Array.isArray(t.players[0].provinces));
  assert.equal(typeof t.fees.toll, 'number');
  assert.deepEqual(t.room, {
    map: 'pulau',
    awards: true,
    startingCash: 10_000_000,
    maxPlayers: null,
    visibility: null,
  });
  assert.equal(t.lobby.host, 'JULE');
  assert.equal(t.lobby.connected, 1);
  assert.equal(t.lobby.afk, 1);
  assert.deepEqual(t.foreign, ['ilramdhan.dev']);
  assert.equal(t.standings[0].name, 'JULE');
  assert.doesNotMatch(JSON.stringify(t), /seed|rng/i);
});

test('buildTable: selama game, afk/auto/terputus & setelan room diambil dari props lobby', () => {
  const g = { ...game(), phase: 'pre_roll', settings: { map: 'pulau' } };
  const lobby = {
    status: 'playing',
    settings: { tempo: 'cepat', visibility: 'private', maxPlayers: 8 },
    players: [
      { id: 'a', name: 'JULE', connected: true, afk: true },
      { id: 'b', name: 'X', connected: false, auto: true },
    ],
  };
  const t = buildTable(g, buildView(g, 'a'), { lobby });
  const by = Object.fromEntries(t.players.map((p) => [p.id, p]));
  assert.equal(by.a.afk, true);
  assert.equal(by.b.auto, true);
  assert.equal(by.b.connected, false);
  assert.equal(t.tempo, 'cepat');
  assert.equal(t.room.visibility, 'private');
  assert.equal(t.room.maxPlayers, 8);
  assert.equal(t.lobby, null);
});

test('diffEvents: kejadian dari selisih snapshot', () => {
  const pl = (o) => ({ id: 'a', name: 'JULE', bankrupt: false, inJail: false, passStart: 0, salary: 800_000, ...o });
  const prev = { round: 1, players: [pl({}), pl({ id: 'b', name: 'X' })], tiles: [[1, 'b', 0, false]], loans: [] };
  const next = {
    round: 2,
    players: [pl({ passStart: 1, inJail: true }), pl({ id: 'b', name: 'X', bankrupt: true })],
    tiles: [
      [1, 'a', 0, false],
      [2, 'a', 1, false],
    ],
    loans: [{ borrower: 'b', lender: 'a', owed: 1_000_000 }],
  };
  const ev = diffEvents(prev, next);
  assert.ok(ev.includes('Ronde 2 dimulai.'));
  assert.ok(ev.includes('JULE lewat START (+Rp800 rb).'));
  assert.ok(ev.includes('JULE masuk Lapas.'));
  assert.ok(ev.includes('X bangkrut.'));
  assert.ok(ev.some((e) => /mengambil alih Banda Aceh dari X/.test(e)));
  assert.ok(ev.some((e) => /JULE membeli Lhokseumawe/.test(e)));
  assert.ok(ev.some((e) => /X meminjam dari JULE/.test(e)));
  assert.deepEqual(diffEvents(null, next), []);
});
