/** Ringkasan hasil sweep (Markdown): kinerja bot vs baseline per dimensi + uji probabilitas empiris. */
import { DOUBLE_P, RULES } from './engine.js';
import { merge } from './run.js';

const pct = (x) => `${(100 * x).toFixed(1)}%`;
const DIFF = { easy: 'Santai', medium: 'Normal', hard: 'Inflasi', extreme: 'Krismon' };
const rp = (v) => `Rp${(v / 1e6).toFixed(2)} jt`;

function summary(a) {
  const g = Math.max(1, a.games);
  return {
    games: a.games,
    first: a.first / g,
    place: a.placeSum / g,
    beatState: a.beatState / g,
    bankrupt: a.bankrupt / g,
    netWorth: a.netWorthSum / g,
    rounds: a.roundsSum / g,
  };
}

function groupBy(results, keyFn) {
  const m = new Map();
  for (const r of results) {
    const k = keyFn(r.cfg);
    if (k === null) continue;
    const cur = m.get(k) ?? { bot: {}, base: {} };
    merge(cur.bot, r.bot);
    if (r.base.games) merge(cur.base, r.base);
    m.set(k, cur);
  }
  return m;
}

function table(title, results, keyFn, label = (k) => k) {
  const rows = [...groupBy(results, keyFn)].map(([k, v]) => [k, summary(v.bot), summary(v.base)]);
  let md = `\n### ${title}\n\n| ${title} | Game | Juara 1 bot | Juara 1 baseline | Δ | Bangkrut bot | Bangkrut baseline | Di atas Negara | Rata posisi | Kekayaan akhir |\n|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const [k, b, base] of rows) {
    const d = base.games ? `${b.first - base.first >= 0 ? '+' : ''}${(100 * (b.first - base.first)).toFixed(1)}` : '–';
    md += `| ${label(k)} | ${b.games} | ${pct(b.first)} | ${base.games ? pct(base.first) : '–'} | ${d} | ${pct(b.bankrupt)} | ${base.games ? pct(base.bankrupt) : '–'} | ${pct(b.beatState)} | ${b.place.toFixed(2)} | ${rp(b.netWorth)} |\n`;
  }
  return md;
}

/** Uji χ² sederhana: statistik dan batas kritis (α = 0,001). */
function chi2(observed, expected) {
  let x = 0;
  observed.forEach((o, i) => {
    if (expected[i] > 0) x += (o - expected[i]) ** 2 / expected[i];
  });
  return x;
}
const CRIT_001 = { 1: 10.83, 2: 13.82, 3: 16.27, 4: 18.47, 5: 20.52 };

function singleTheory(n, prefer) {
  // P(maks n dadu = k) = (k/6)^n − ((k−1)/6)^n; minimum simetris.
  return [1, 2, 3, 4, 5, 6].map((k) => {
    const kk = prefer === 'low' ? 7 - k : k;
    return (kk / 6) ** n - ((kk - 1) / 6) ** n;
  });
}

function probabilitySection(all) {
  let md = '\n## Uji probabilitas (empiris vs teori)\n\n';
  md +=
    '| Zona kocok | Lemparan | Kembar empiris | Teori (game) | χ² (df=1) | Lolos α=0,001 |\n|---|---|---|---|---|---|\n';
  for (const lv of ['perfect', 'biasa', 'cupu']) {
    const n = all.rolls[lv];
    const d = all.doubles[lv];
    if (!n) continue;
    const p = DOUBLE_P[lv];
    const x = chi2([d, n - d], [n * p, n * (1 - p)]);
    md += `| ${lv} | ${n} | ${pct(d / n)} | ${pct(p)} | ${x.toFixed(2)} | ${x < CRIT_001[1] ? 'ya' : '**TIDAK**'} |\n`;
  }
  md +=
    '\nLemparan satu dadu (Razia, Pengadilan, kartu). Perfect = +1 dadu, Pengacara = +1 dadu, ambil tertinggi (atau terendah untuk kartu bayar per angka):\n\n';
  md += '| Jenis | Lemparan | Distribusi 1..6 empiris | χ² (df=5) | Lolos |\n|---|---|---|---|---|\n';
  for (const [k, h] of Object.entries(all.single).sort()) {
    const total = h.reduce((s, v) => s + v, 0);
    if (total < 30) continue;
    const [kind, rest] = k.split(':');
    const lawyer = rest.includes('+pengacara');
    const level = rest.replace('+pengacara', '');
    const prefer = kind === 'card-low' ? 'low' : 'high';
    const n = 1 + (lawyer ? 1 : 0) + (level === 'perfect' ? 1 : 0);
    const exp = singleTheory(n, prefer).map((p) => p * total);
    const x = chi2(h, exp);
    md += `| ${k} | ${total} | ${h.map((v) => (v / total).toFixed(3)).join(' ')} | ${x.toFixed(2)} | ${x < CRIT_001[5] ? 'ya' : '**TIDAK**'} |\n`;
  }
  if (all.visits) {
    const total = all.visits.reduce((s, v) => s + v, 0);
    const ranked = all.visits.map((v, i) => [i, v / total]).sort((a, b) => b[1] - a[1]);
    md +=
      '\nPetak paling sering didarati (semua pemain, semua game):\n\n| Petak | Jenis | Frekuensi |\n|---|---|---|\n';
    for (const [i, f] of ranked.slice(0, 10)) {
      const t = RULES.tiles[i];
      md += `| ${i} ${t.name} | ${t.kind} | ${pct(f)} |\n`;
    }
  }
  return md;
}

function invalidSection(all) {
  const rows = Object.entries(all.invalid).sort((a, b) => b[1] - a[1]);
  let md = `\n## Kesehatan keputusan bot\n\n- Total keputusan: ${all.decisions}\n- Error/exception policy: ${all.errors}\n- Game kena batas giliran (macet): ${all.timeouts}\n`;
  if (!rows.length) return md + '- Keputusan tidak sah: 0\n';
  md += '\n| Keputusan tidak sah (bot) | Jumlah |\n|---|---|\n';
  for (const [k, v] of rows) md += `| ${k} | ${v} |\n`;
  return md;
}

function behaviourSection(all) {
  const m = all.me;
  const g = Math.max(1, all.games);
  const r = (k) => (m[k] / g).toFixed(2);
  const rolls = m.roll_perfect + m.roll_biasa + m.roll_cupu || 1;
  return `\n## Perilaku bot (rata-rata per game)\n\n| Metrik | Nilai |\n|---|---|\n| Beli / tawaran beli | ${r('buys')} / ${r('buyOffers')} (${pct(m.buys / Math.max(1, m.buyOffers))}) |\n| Ambil alih / tawaran | ${r('takeovers')} / ${r('takeoverOffers')} |\n| Bangun | ${r('upgrades')} |\n| Sewa diterima / dibayar | ${rp(m.rentGot / g)} / ${rp(m.rentPaid / g)} |\n| Setor ke Negara | ${rp(m.toState / g)} |\n| Pinjol / pinjaman pemain / gagal bayar | ${r('pinjol')} / ${r('loans')} / ${r('defaults')} |\n| Masuk Lapas / bayar jaminan | ${r('jail')} / ${r('bails')} |\n| Gadai / jual bangunan | ${r('mortgages')} / ${r('sells')} |\n| Kartu Simpanan dipakai | ${r('keepUsed')} |\n| Zona kocok Perfect / Biasa / Cupu | ${pct(m.roll_perfect / rolls)} / ${pct(m.roll_biasa / rolls)} / ${pct(m.roll_cupu / rolls)} |\n`;
}

export function report(results, { games, seconds }) {
  const arena = results.filter((r) => r.cfg.bot === 'arena');
  const grind = results.filter((r) => r.cfg.bot === 'grind');
  const def = arena.filter((r) => r.cfg.variant === 'default');
  const all = {};
  for (const r of results) {
    merge(all, r.bot);
    if (r.base.games) merge(all, r.base);
  }
  const botAll = {};
  for (const r of def) merge(botAll, r.bot);
  const baseAll = {};
  for (const r of def) merge(baseAll, r.base);
  const b = summary(botAll);
  const s = summary(baseAll);
  let md = `# Laporan simulasi Warga +62\n\n${results.length} konfigurasi × ${games} game (bot dan baseline Autopilot memakai seed yang sama), ${seconds} dtk.\n\n`;
  md += `## Ringkasan (bot arena, varian default)\n\n| | Bot | Baseline (Autopilot game) |\n|---|---|---|\n| Juara 1 di antara warga | ${pct(b.first)} | ${pct(s.first)} |\n| Finis di atas Negara | ${pct(b.beatState)} | ${pct(s.beatState)} |\n| Bangkrut | ${pct(b.bankrupt)} | ${pct(s.bankrupt)} |\n| Rata posisi | ${b.place.toFixed(2)} | ${s.place.toFixed(2)} |\n| Kekayaan akhir | ${rp(b.netWorth)} | ${rp(s.netWorth)} |\n| Ronde rata-rata | ${b.rounds.toFixed(1)} | ${s.rounds.toFixed(1)} |\n`;
  md += table(
    'Tingkat',
    def,
    (c) => c.difficulty,
    (k) => DIFF[k],
  );
  md += table(
    'Modal awal',
    def,
    (c) => c.startingCash,
    (k) => rp(Number(k)),
  );
  md += table('Mode', def, (c) => (c.mode === 'rounds' ? `Ronde ${c.maxRounds}` : 'Survival'));
  md += table('Jumlah pemain', def, (c) => c.n);
  md += table('Lawan', def, (c) => c.mix);
  md += table('Tingkat × pemain', def, (c) => `${DIFF[c.difficulty]} ${c.n}p`);
  md += table('Tingkat × modal', def, (c) => `${DIFF[c.difficulty]} ${rp(c.startingCash)}`);
  md += table(
    'Varian bot (meja campur)',
    arena.filter((r) => r.cfg.mix === 'campur'),
    (c) => c.variant,
  );
  if (grind.length) md += table('Grind: pemenang', grind, (c) => `${c.n} akun`);
  md += behaviourSection(botAll);
  md += invalidSection(botAll);
  md += probabilitySection(all);
  return md;
}
