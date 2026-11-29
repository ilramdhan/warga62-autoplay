#!/usr/bin/env node
/**
 * Sweep simulasi: semua kombinasi setelan room yang memengaruhi aturan × jumlah pemain × campuran lawan.
 * Peta, Malam penghargaan, Tempo, dan Akses tidak mengubah aturan ("Papan dan aturannya sama di semua peta"),
 * jadi tidak ikut di-sweep.
 *
 *   node sim/run.js [--games 200] [--out sim/out] [--quick] [--workers N]
 *
 * Tiap konfigurasi dimainkan dua kali dengan seed yang sama: kursi "me" = bot, lalu kursi "me" = Autopilot
 * game (baseline), supaya selisihnya = kontribusi strategi bot, bukan keberuntungan dadu.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Game } from './engine.js';
import { botAgent, OPPONENTS } from './agents.js';

const DIFFS = ['easy', 'medium', 'hard', 'extreme'];
const CASH = [5e6, 1e7, 15e6];
const MODES = [
  { mode: 'survival' },
  { mode: 'rounds', maxRounds: 10 },
  { mode: 'rounds', maxRounds: 15 },
  { mode: 'rounds', maxRounds: 20 },
];
const SIZES = [2, 3, 4, 5, 6, 7, 8];
/** Campuran lawan: semua tipe sama, atau campuran berputar. */
const MIXES = {
  autopilot: ['autopilot'],
  agresif: ['agresif'],
  hemat: ['hemat'],
  acak: ['acak'],
  bot: ['bot'],
  normal: ['normal'],
  campur: ['autopilot', 'agresif', 'hemat', 'acak', 'bot'],
};
/** Varian bot untuk fine-tuning (riskTolerance / reserveRounds). */
const VARIANTS = {
  default: {},
  hati2: { strategy: { riskTolerance: 0.2, reserveRounds: 1.5 } },
  berani: { strategy: { riskTolerance: 0.8, reserveRounds: 0.7 } },
};

function configs({ quick, normal }) {
  const out = [];
  // Meja nyata pengguna: 1 smart vs (n−1) akun mode normal, semua tingkat × modal × mode.
  if (normal) {
    for (const difficulty of DIFFS) {
      for (const startingCash of CASH) {
        for (const m of MODES) {
          for (const n of [4, 6, 8]) {
            out.push({ difficulty, startingCash, ...m, n, mix: 'normal', variant: 'default', bot: 'arena' });
          }
        }
      }
    }
    return out;
  }
  const pick = (arr, q) => (quick ? q : arr);
  for (const difficulty of pick(DIFFS, ['medium', 'extreme'])) {
    for (const startingCash of pick(CASH, [5e6, 15e6])) {
      for (const m of pick(MODES, [MODES[0], MODES[1]])) {
        for (const n of pick(SIZES, [2, 4, 8])) {
          for (const mix of pick(Object.keys(MIXES), ['autopilot', 'campur'])) {
            for (const variant of Object.keys(VARIANTS)) {
              // Varian tuning hanya di meja campur supaya sweep tetap terjangkau.
              if (variant !== 'default' && mix !== 'campur') continue;
              out.push({ difficulty, startingCash, ...m, n, mix, variant, bot: 'arena' });
            }
          }
        }
      }
    }
  }
  // Mode grind: semua kursi akun sendiri; pemenang = "me", sisanya pengumpan.
  for (const difficulty of pick(DIFFS, ['medium'])) {
    for (const startingCash of pick(CASH, [1e7])) {
      for (const m of pick(MODES, [MODES[0]])) {
        for (const n of pick(SIZES, [2, 4])) {
          out.push({ difficulty, startingCash, ...m, n, mix: 'grind', variant: 'default', bot: 'grind' });
        }
      }
    }
  }
  return out;
}

function seat(cfg, seatIdx, asBaseline) {
  if (cfg.bot === 'grind') {
    const names = Array.from({ length: cfg.n }, (_, i) => (i === 0 ? 'me' : `o${i}`));
    return botAgent({ mode: 'grind', winnerName: 'me', accounts: names, label: seatIdx === 0 ? 'winner' : 'feeder' });
  }
  if (seatIdx === 0) {
    return asBaseline ? OPPONENTS.autopilot() : botAgent({ ...VARIANTS[cfg.variant], label: `bot-${cfg.variant}` });
  }
  const mix = MIXES[cfg.mix];
  return OPPONENTS[mix[(seatIdx - 1) % mix.length]]();
}

function playConfig(cfg, games, baseSeed) {
  const agg = { bot: newAgg(), base: newAgg() };
  for (let g = 0; g < games; g++) {
    const seed = (baseSeed + g * 7919) >>> 0;
    for (const which of cfg.bot === 'grind' ? ['bot'] : ['bot', 'base']) {
      const ids = Array.from({ length: cfg.n }, (_, i) => (i === 0 ? 'me' : `o${i}`));
      const agents = Object.fromEntries(ids.map((id, i) => [id, seat(cfg, i, which === 'base')]));
      const settings = {
        difficulty: cfg.difficulty,
        startingCash: cfg.startingCash,
        mode: cfg.mode,
        maxRounds: cfg.maxRounds ?? 15,
      };
      const game = new Game({ seed, players: ids.map((id) => ({ id })), agents, settings, track: which === 'bot' });
      add(agg[which], game.play(), cfg.n);
    }
  }
  return { cfg, ...agg };
}

function newAgg() {
  return {
    games: 0,
    first: 0,
    placeSum: 0,
    beatState: 0,
    bankrupt: 0,
    bankruptRoundSum: 0,
    survivedOthersSum: 0,
    netWorthSum: 0,
    roundsSum: 0,
    crisis: 0,
    timeouts: 0,
    errors: 0,
    decisions: 0,
    invalid: {},
    me: {},
    oppInvalid: {},
    rolls: { perfect: 0, biasa: 0, cupu: 0 },
    doubles: { perfect: 0, biasa: 0, cupu: 0 },
    single: {},
    visits: null,
  };
}

const SUM_KEYS = [
  'buys',
  'buyOffers',
  'takeovers',
  'takeoverOffers',
  'upgrades',
  'rentPaid',
  'rentGot',
  'toState',
  'pinjol',
  'loans',
  'loansGiven',
  'defaults',
  'jail',
  'bails',
  'mortgages',
  'sells',
  'keepUsed',
];

function add(a, r, n) {
  const me = r.players.me;
  a.games++;
  if (me.place === 1) a.first++;
  a.placeSum += me.place;
  if (me.beatState) a.beatState++;
  if (me.bankrupt) {
    a.bankrupt++;
    a.bankruptRoundSum += me.bankruptRound;
  }
  a.survivedOthersSum += n - me.place;
  a.netWorthSum += me.netWorth;
  a.roundsSum += r.rounds;
  if (r.crisis) a.crisis++;
  if (r.timeout) a.timeouts++;
  for (const [id, p] of Object.entries(r.players)) {
    a.errors += p.stats.errors;
    a.decisions += p.stats.decisions;
    const target = id === 'me' ? a.invalid : a.oppInvalid;
    for (const [k, v] of Object.entries(p.stats.invalid)) target[k] = (target[k] ?? 0) + v;
    for (const lv of ['perfect', 'biasa', 'cupu']) {
      a.rolls[lv] += p.stats.rolls[lv];
      a.doubles[lv] += p.stats.doubles[lv];
    }
    for (const [k, h] of Object.entries(p.stats.single)) {
      const x = (a.single[k] ??= [0, 0, 0, 0, 0, 0]);
      h.forEach((v, i) => (x[i] += v));
    }
  }
  for (const k of SUM_KEYS) a.me[k] = (a.me[k] ?? 0) + me.stats[k];
  for (const lv of ['perfect', 'biasa', 'cupu']) a.me[`roll_${lv}`] = (a.me[`roll_${lv}`] ?? 0) + me.stats.rolls[lv];
  if (r.visits) {
    a.visits ??= new Array(r.visits.length).fill(0);
    r.visits.forEach((v, i) => (a.visits[i] += v));
  }
}

function merge(into, a) {
  for (const [k, v] of Object.entries(a)) {
    if (typeof v === 'number') into[k] = (into[k] ?? 0) + v;
    else if (Array.isArray(v)) {
      into[k] ??= new Array(v.length).fill(0);
      v.forEach((x, i) => (into[k][i] += x));
    } else if (v && typeof v === 'object') merge((into[k] ??= {}), v);
  }
  return into;
}

// ---------------- worker ----------------
if (!isMainThread) {
  const { jobs, games } = workerData;
  for (const [i, cfg] of jobs) parentPort.postMessage({ i, res: playConfig(cfg, games, 1000 + i * 104729) });
  parentPort.postMessage({ done: true });
} else {
  main();
}

async function main() {
  const args = Object.fromEntries(
    process.argv
      .slice(2)
      .map((a, i, arr) =>
        a.startsWith('--')
          ? [a.slice(2), arr[i + 1]?.startsWith('--') || arr[i + 1] === undefined ? true : arr[i + 1]]
          : [],
      )
      .filter((x) => x.length),
  );
  const quick = Boolean(args.quick);
  const normal = Boolean(args.normal);
  const games = Number(args.games ?? (quick ? 40 : 200));
  const outDir = String(args.out ?? 'sim/out');
  const cfgs = configs({ quick, normal });
  const nWorkers = Math.max(1, Math.min(Number(args.workers ?? availableParallelism()), cfgs.length));
  console.log(`Sweep: ${cfgs.length} konfigurasi × ${games} game (× 2 bot/baseline) di ${nWorkers} worker…`);
  const t0 = Date.now();
  const results = new Array(cfgs.length);
  const buckets = Array.from({ length: nWorkers }, () => []);
  cfgs.forEach((c, i) => buckets[i % nWorkers].push([i, c]));
  let done = 0;
  await Promise.all(
    buckets.map(
      (jobs) =>
        new Promise((resolve, reject) => {
          const w = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs, games } });
          w.on('message', (m) => {
            if (m.done) return resolve();
            results[m.i] = m.res;
            if (++done % 50 === 0 || done === cfgs.length) {
              console.log(`  ${done}/${cfgs.length} (${Math.round((Date.now() - t0) / 1000)} dtk)`);
            }
          });
          w.on('error', reject);
        }),
    ),
  );
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/results.json`, JSON.stringify({ games, results }, null, 0));
  const { report } = await import('./report.js');
  const md = report(results, { games, seconds: Math.round((Date.now() - t0) / 1000), normal });
  writeFileSync(`${outDir}/report.md`, md);
  console.log(md);
  console.log(`\nSelesai dalam ${Math.round((Date.now() - t0) / 1000)} dtk. Hasil: ${outDir}/report.md`);
}

export { merge, configs, playConfig };
