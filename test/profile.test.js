import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile, newlyDone, achievementKey } from '../src/core/state/profile.js';
import { profileDue, PROFILE_GAP_MS } from '../src/core/handlers/profile-sync.js';
import { sanitizeBotEvent } from '../src/core/protocol.js';

// Snapshot (bentuk snapshotProfile) dari teks /profil asli, Des 2026 (angka diringkas).
const SNAP = {
  level: {
    title: 'Level 42',
    p: ['Kebal Hukum: Sidang ditunda, vonis dapat diskon.', '1553/4400 XP ke level 43', 'Total 95853 XP.'],
    bar: { now: 1553, max: 4400 },
  },
  weekly: [
    { p: ['Pakai 3 kartu Simpanan.', 'Selesai minggu ini.'], span: ['SAH', '+100 XP'], bar: null },
    { p: ['Lempar Perfect 5 kali.'], span: ['+100 XP', '2/5'], bar: { now: 2, max: 5 } },
  ],
  achievements: [
    {
      group: 'Warga baru',
      p: ['KTP Jadi Juga', 'Selesaikan game online pertama.', 'Dicap 12 Nov 2026, 15.06 WIB. Hadiah: gelar.'],
      span: ['SAH', '+50 XP', 'Dicap 12 Nov 2026, 15.06 WIB.'],
      bar: null,
    },
    {
      group: 'Kartu',
      p: ['Kolektor Kartu Sakti', 'Pakai kesepuluh kartu Simpanan (total).', 'Hadiah: gelar.'],
      span: ['+200 XP', '8/10'],
      bar: { now: 8, max: 10 },
    },
    {
      group: 'Rahasia',
      p: ['', 'Petunjuk: Kaya mendadak, lalu…', 'Hadiah: gelar.'],
      span: ['???', 'Pencapaian rahasia', '+100 XP'],
      bar: null,
    },
  ],
  stats: [
    ['Game', '610'],
    ['Warga terbaik', '28'],
    ['Selesai', '97%'],
    ['Kabur', '18'],
    ['Dadu kembar', '1806'],
    ['Sewa diterima', 'Rp273,7 jt'],
    ['Setor ke Negara', 'Rp881,7 jt'],
  ],
  breakdown: [
    ['Per peta', [['Pulau', '250 game, 10 warga terbaik']]],
    ['Per tingkat', [['Inflasi', '146 game, 16 warga terbaik']]],
  ],
  history: [
    {
      p: ['8 pemain, Desa Sawah, Inflasi, 21 ronde, 3 Des 2026, 05.35 WIB', 'Piala: Hoki Kembar, Tangan Dewa'],
      span: ['Juara 2Warga terbaik', 'Warga terbaik', '+310 XP'],
      bar: null,
    },
    { p: ['8 pemain, Desa Sawah, Inflasi, 16 ronde, 3 Des 2026, 04.30 WIB'], span: ['Kabur', '+0 XP'], bar: null },
  ],
};

test('parseProfile: level, XP, kerja bakti, pencapaian, statistik, riwayat', () => {
  const p = parseProfile(SNAP);
  assert.deepEqual([p.level, p.job, p.xp, p.xpNext, p.xpTotal], [42, 'Kebal Hukum', 1553, 4400, 95853]);
  assert.deepEqual(p.missions, [
    { name: 'Pakai 3 kartu Simpanan.', done: true, progress: null, total: null },
    { name: 'Lempar Perfect 5 kali.', done: false, progress: 2, total: 5 },
  ]);
  const [ktp, kolektor, rahasia] = p.achievements;
  assert.deepEqual(ktp, {
    id: 'ktp-jadi-juga',
    name: 'KTP Jadi Juga',
    group: 'Warga baru',
    xp: 50,
    done: true,
    progress: null,
    total: null,
    date: '12 Nov 2026, 15.06 WIB',
  });
  assert.equal(kolektor.id, 'kolektor-kartu-sakti');
  assert.deepEqual([kolektor.done, kolektor.progress, kolektor.total, kolektor.date], [false, 8, 10, null]);
  assert.deepEqual([rahasia.id, rahasia.name, rahasia.done], ['rahasia-kaya-mendadak', null, false]);
  assert.equal(p.stats.games, 610);
  assert.equal(p.stats.finishRate, 97);
  assert.equal(p.stats.rentReceived, 273_700_000);
  assert.deepEqual(p.stats.perMap, { Pulau: { games: 250, juara2: 10 } });
  assert.deepEqual(p.history[0], {
    rank: 2,
    forfeited: false,
    best: 'warga',
    xp: 310,
    players: 8,
    map: 'Desa Sawah',
    difficulty: 'Inflasi',
    rounds: 21,
    date: '3 Des 2026, 05.35 WIB',
    awards: ['Hoki Kembar', 'Tangan Dewa'],
  });
  assert.deepEqual([p.history[1].rank, p.history[1].forfeited, p.history[1].xp], [null, true, 0]);
});

test('parseProfile: input rusak -> null / bagian kosong, tidak melempar', () => {
  assert.equal(parseProfile(null), null);
  const p = parseProfile({ level: { title: 'Level 3', p: [] } });
  assert.equal(p.level, 3);
  assert.deepEqual([p.missions, p.achievements, p.history], [[], [], []]);
});

test('newlyDone & profileDue', () => {
  const p = parseProfile(SNAP);
  assert.deepEqual(newlyDone(new Set(), p).map(achievementKey), ['ktp-jadi-juga']);
  assert.deepEqual(newlyDone(new Set(['ktp-jadi-juga']), p), []);
  assert.ok(profileDue({}, 1));
  assert.ok(!profileDue({ profileAt: 1000 }, 1000 + PROFILE_GAP_MS - 1));
  assert.ok(profileDue({ profileAt: 1000 }, 1000 + PROFILE_GAP_MS));
  assert.ok(profileDue({ profileAt: 1000, gameOverAt: 2000 }, 3000), 'sekali setelah game_over');
});

test('sanitizeBotEvent: event profile lolos dengan field yang dikenal', () => {
  const e = sanitizeBotEvent({ type: 'profile', ts: 5, ...parseProfile(SNAP), html: '<b>' });
  assert.equal(e.type, 'profile');
  assert.equal(e.xp, 1553);
  assert.equal(e.achievements.length, 3);
  assert.equal('html' in e, false);
});
