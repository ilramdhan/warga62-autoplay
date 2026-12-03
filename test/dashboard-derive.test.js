import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  historyCsv,
  issuesOf,
  modeSeries,
  modeTotals,
  pushTrajectory,
  rolesOf,
  visibleName,
  winChances,
  worst,
} from '../src/dashboard/src/lib/derive.js';
import { staticFile } from '../src/runner/dashboard.js';

const now = 1_000_000_000;

test('dashboard UI: masalah akun (browser, error baru, pemain asing, diam lama)', () => {
  const st = {
    now,
    feed: [
      { ts: now - 60_000, nick: 'A', kind: 'error', msg: '10.11.00 error Halaman crash' },
      { ts: now - 10 * 60_000, nick: 'B', kind: 'info', msg: 'x' },
    ],
  };
  const a = issuesOf({ nick: 'A', state: 'online' }, st, true);
  assert.deepEqual(a, [['bad', 'error: Halaman crash']]);
  assert.equal(worst(a), 'bad');
  const b = issuesOf({ nick: 'B', state: 'online', paused: true }, st, true);
  assert.deepEqual(b, [
    ['warn', 'bot dijeda'],
    ['warn', 'diam 10 mnt'],
  ]);
  assert.equal(issuesOf({ nick: 'B', state: 'online' }, st, false).length, 0, 'diam hanya saat game jalan');
  assert.equal(issuesOf({ nick: 'C', state: 'online', status: { reason: 'foreign' } }, st, false)[0][0], 'bad');
  assert.equal(worst([]), 'ok');
});

test('dashboard UI: peran akun dan nick tak terlihat', () => {
  const cfg = { achieveTarget: 'A', beatNegaraAccount: 'C' };
  assert.deepEqual(rolesOf({ nick: 'A', mode: 'achieve', role: 'host' }, cfg), ['host', 'utama']);
  assert.deepEqual(rolesOf({ nick: 'B', mode: 'achieve' }, cfg), ['pendukung']);
  assert.deepEqual(rolesOf({ nick: 'C', mode: 'arena' }, cfg), ['kejar Negara']);
  assert.equal(visibleName('ㅤ', 'Dewi'), 'Dewi (nick tak terlihat)');
  assert.equal(visibleName('JULE', 'x'), 'JULE');
});

test('dashboard UI: win rate & peringkat per mode (bergulir 7 hari), CSV', () => {
  const hist = {
    byNick: {
      A: {
        played: 3,
        wins: 2,
        rankSum: 5,
        ranked: 3,
        days: { '2026-12-01': { played: 3, wins: 2, rankSum: 5, ranked: 3 } },
      },
      B: {
        played: 2,
        wins: 0,
        rankSum: 6,
        ranked: 2,
        days: { '2026-12-01': { played: 2, wins: 0, rankSum: 6, ranked: 2 } },
      },
      C: {
        played: 1,
        wins: 1,
        rankSum: 1,
        ranked: 1,
        days: { '2026-12-02': { played: 1, wins: 1, rankSum: 1, ranked: 1 } },
      },
    },
  };
  const accounts = [
    { nick: 'A', mode: 'arena' },
    { nick: 'B', mode: 'grind' },
    { nick: 'C', mode: 'grind', profile: { level: 3, job: 'Warga, "baru"' } },
  ];
  const { modes, rows } = modeSeries(hist, accounts);
  assert.deepEqual(modes, ['arena', 'grind']);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].arenaWin, 66.7);
  assert.equal(rows[0].grindRank, 3);
  assert.equal(rows[1].arenaWin, 66.7, 'jendela bergulir membawa hari sebelumnya');
  assert.equal(rows[1].grindWin, 33.3, 'grind 2 hari: menang 1 dari 3');
  assert.equal(modeSeries(hist, accounts, 14, 1).rows[1].arenaWin, null, 'jendela 1 hari: hari tanpa game = celah');
  assert.deepEqual(
    modeTotals(hist, accounts).map((t) => [t.mode, t.wins, t.ranked]),
    [
      ['arena', 2, 3],
      ['grind', 1, 3],
    ],
  );
  const csv = historyCsv(hist, accounts).trim().split('\n');
  assert.equal(csv[0], 'akun,mode,level,pangkat,tanggal,main,menang,rata_peringkat');
  assert.equal(csv[1], 'A,arena,,,2026-12-01,3,2,1.67');
  assert.equal(csv[3], 'C,grind,3,"Warga, ""baru""",2026-12-02,1,1,1.00');
});

test('dashboard UI: lintasan kekayaan satu titik per ronde, game baru = mulai ulang', () => {
  const tb = (round, worth, ids = ['p1', 'p2']) => ({
    round,
    players: ids.map((id) => ({ id, netWorth: worth, bankrupt: false })),
  });
  let t = pushTrajectory(null, tb(1, 10));
  t = pushTrajectory(t, tb(1, 12));
  assert.equal(t.points.length, 1);
  assert.equal(t.points[0].p1, 12);
  const same = pushTrajectory(t, tb(1, 12));
  assert.equal(same, t, 'tanpa perubahan = objek sama (tanpa render ulang)');
  t = pushTrajectory(t, tb(2, 15));
  assert.equal(t.points.length, 2);
  t = pushTrajectory(t, tb(1, 10, ['p1', 'p3']));
  assert.equal(t.points.length, 1, 'susunan pemain berubah = game baru');
  assert.equal(pushTrajectory(t, null), t);
});

test('dashboard: file statis hanya dari folder build, tipe dikenal, tanpa keluar folder', () => {
  const dir = mkdtempSync(join(tmpdir(), 'w62-dash-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'app.js'), 'x');
  writeFileSync(join(dir, 'assets', 'secret.json'), '{}');
  const base = dir.endsWith('/') ? dir : `${dir}/`;
  assert.equal(staticFile(base, '/assets/app.js').type, 'text/javascript; charset=utf-8');
  assert.equal(staticFile(base, '/assets/secret.json'), null, 'tipe tak dikenal');
  assert.equal(staticFile(base, '/assets/../../etc/passwd.js'), null);
  assert.equal(staticFile(base, '/assets/%2e%2e/%2e%2e/x.js'), null);
  assert.equal(staticFile(base, '/assets/missing.js'), null);
  assert.equal(staticFile(base, '/assets/%E0%A4%A'), null, 'URI rusak');
});

test('winChances: total 1, pemimpin terbesar, makin tajam di ronde akhir, bangkrut 0', () => {
  const players = [
    { id: 'a', name: 'A', netWorth: 9_000_000 },
    { id: 'b', name: 'B', netWorth: 5_000_000 },
    { id: 'c', name: 'C', netWorth: 0, bankrupt: true },
  ];
  const early = winChances({ players, maxRounds: 20, roundsLeft: 19, gameMode: 'ronde', treasury: 0 });
  const late = winChances({ players, maxRounds: 20, roundsLeft: 1, gameMode: 'ronde', treasury: 0 });
  assert.ok(Math.abs(early.reduce((s, r) => s + r.chance, 0) - 1) < 1e-9);
  assert.equal(early[0].id, 'a');
  assert.ok(late[0].chance > early[0].chance);
  assert.equal(early.length, 2);
  // Tidak boleh langsung 100%/0% selama game masih berjalan.
  assert.ok(late[0].chance > 0.6 && late[0].chance < 0.95);
  const mid = winChances({ players, maxRounds: 20, roundsLeft: 6, gameMode: 'ronde', treasury: 0 });
  assert.ok(mid[1].chance > 0.05);
  const neg = winChances({ players, maxRounds: 20, roundsLeft: 1, gameMode: 'ronde', treasury: 30_000_000 });
  assert.equal(neg[0].id, 'state');
  assert.equal(winChances({ players, phase: 'game_over' })[0].chance, 1);
});
