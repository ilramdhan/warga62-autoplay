// Data turunan untuk dashboard: murni (tanpa DOM/React), dites di test/dashboard-derive.test.js.

export const QUIET_MS = 5 * 60 * 1000; // akun tanpa log selama ini saat game jalan = mungkin macet
export const MODE_ORDER = ['arena', 'achieve', 'grind', 'normal'];
export const MODE_LABEL = { arena: 'Arena', achieve: 'Pencapaian', grind: 'Grinding XP', normal: 'Normal' };

const key = (s) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
export const sameName = (a, b) => key(a) === key(b) && key(a) !== '';

// Nick tak terlihat (huruf pengisi U+3164 dsb.) ditampilkan dengan nama profil.
const INVISIBLE = /[\sㅤᅟᅠ​-‍⁠﻿]/g;
export const visibleName = (name, label) =>
  String(name ?? '').replace(INVISIBLE, '') ? name : `${label} (nick tak terlihat)`;

/** Pesan log tanpa awalan jam & level ("10.11.00 error …"). */
export const cleanMsg = (m) => String(m ?? '').replace(/^\d\d[.:]\d\d[.:]\d\d (info|warn|error|debug) /, '');

export const gameRunning = (tb) => Boolean(tb?.phase && tb.phase !== 'game_over');

/**
 * Masalah satu akun: [['bad'|'warn', teks]]. Urutan = prioritas (yang pertama ditampilkan sebagai ringkasan).
 * @param {object} a akun dari /api/state
 * @param {{ now: number, feed: Array<{ts:number, nick:string, kind:string, msg:string}> }} st
 * @param {boolean} running ada game berjalan
 */
export function issuesOf(a, st, running) {
  const out = [];
  // Bot sengaja dihentikan dari dashboard: bukan masalah.
  if (st.idle && a.state === 'berhenti') return out;
  if (a.state === 'memulai') out.push(['warn', 'browser memulai']);
  else if (a.state !== 'online') out.push(['bad', a.state === 'berhenti' ? 'berhenti' : `browser ${a.state}`]);
  const feed = st.feed ?? [];
  const lastErr = feed.findLast((f) => f.nick === a.nick && f.kind === 'error');
  if (lastErr && st.now - lastErr.ts < 3 * 60 * 1000) out.push(['bad', `error: ${cleanMsg(lastErr.msg).slice(0, 80)}`]);
  if (a.status?.reason === 'foreign') out.push(['bad', 'pemain asing di room, bot berhenti']);
  if (a.stale) out.push(['warn', 'perlu restart (pengaturan berubah)']);
  if (a.paused) out.push(['warn', 'bot dijeda']);
  const lastLog = feed.findLast((f) => f.nick === a.nick);
  if (running && a.state === 'online' && lastLog && st.now - lastLog.ts > QUIET_MS) {
    out.push(['warn', `diam ${Math.round((st.now - lastLog.ts) / 60000)} mnt`]);
  }
  return out;
}

/**
 * Satu kosakata status untuk semua halaman: masalah pertama bila ada, selain itu keadaan bot.
 * @returns {[level: 'ok'|'warn'|'bad', label: string]}
 */
export function statusOf(a, list) {
  if (list?.length) return [worst(list), list[0][1]];
  const s = a.status ?? {};
  if (a.state !== 'online') return ['ok', a.state];
  if (s.state === 'acting') return ['ok', s.handler ? `bertindak (${s.handler})` : 'bertindak'];
  if (s.state === 'waiting') return ['ok', 'menunggu giliran'];
  return ['ok', 'online'];
}

export const worst = (list) => (list.some((x) => x[0] === 'bad') ? 'bad' : list.length ? 'warn' : 'ok');

/** Peran tampilan akun: host, akun utama/pendukung mode Pencapaian, Kejar kalahkan Negara. */
export function rolesOf(a, cfg) {
  const roles = [];
  if (a.role === 'host') roles.push('host');
  if (a.mode === 'achieve') roles.push(cfg?.achieveTarget === a.nick ? 'utama' : 'pendukung');
  if (cfg?.beatNegaraAccount && cfg.beatNegaraAccount === a.nick) roles.push('kejar Negara');
  return roles;
}

/** Pemain urut kekayaan bersih, bangkrut di bawah. */
export const rankNow = (players) =>
  [...(players ?? [])].sort((a, b) => Number(a.bankrupt) - Number(b.bankrupt) || (b.netWorth ?? 0) - (a.netWorth ?? 0));

const empty = () => ({ played: 0, wins: 0, rankSum: 0, ranked: 0 });
const add = (t, d) => {
  t.played += d?.played ?? 0;
  t.wins += d?.wins ?? 0;
  t.rankSum += d?.rankSum ?? 0;
  t.ranked += d?.ranked ?? 0;
  return t;
};
export const winRate = (t) => (t?.ranked ? t.wins / t.ranked : null);
export const avgRank = (t) => (t?.ranked ? t.rankSum / t.ranked : null);

/**
 * Win rate & rata-rata peringkat per mode per hari. Mode = mode akun SAAT INI (riwayat tidak menyimpan mode).
 * @param {{ byNick: Record<string, {days: Record<string, object>}> }|null} hist
 * @param {Array<{nick:string, mode:string}>} accounts
 * Nilai tiap hari = jendela bergulir `window` hari (jumlah menang ÷ jumlah berperingkat), supaya tidak berisik.
 * @param {number} [limit] jumlah hari terakhir
 * @param {number} [window] lebar jendela bergulir (hari kalender yang punya data)
 * @returns {{ modes: string[], rows: Array<{day:string, [mode:string]: any}> }}
 */
export function modeSeries(hist, accounts, limit = 14, window = 7) {
  const modeOf = new Map(accounts.map((a) => [a.nick, a.mode]));
  const byDay = {};
  const modes = new Set();
  for (const [nick, h] of Object.entries(hist?.byNick ?? {})) {
    const mode = modeOf.get(nick);
    if (!mode) continue;
    for (const [day, d] of Object.entries(h.days ?? {})) {
      modes.add(mode);
      add(((byDay[day] ??= {})[mode] ??= empty()), d);
    }
  }
  const all = Object.keys(byDay).sort();
  const list = MODE_ORDER.filter((m) => modes.has(m));
  const rows = all.slice(-limit).map((day) => {
    const row = { day };
    const span = all.slice(Math.max(0, all.indexOf(day) - window + 1), all.indexOf(day) + 1);
    for (const m of list) {
      const t = span.reduce((acc, d) => add(acc, byDay[d][m]), empty());
      row[`${m}Win`] = t?.ranked ? Math.round(winRate(t) * 1000) / 10 : null;
      row[`${m}Rank`] = t?.ranked ? Math.round(avgRank(t) * 100) / 100 : null;
      row[`${m}Games`] = t?.played ?? 0;
    }
    return row;
  });
  return { modes: list, rows };
}

/** Total semua hari per mode (untuk KPI). */
export function modeTotals(hist, accounts) {
  const modeOf = new Map(accounts.map((a) => [a.nick, a.mode]));
  const out = {};
  for (const [nick, h] of Object.entries(hist?.byNick ?? {})) {
    const mode = modeOf.get(nick);
    if (mode) add((out[mode] ??= empty()), h);
  }
  return MODE_ORDER.filter((m) => out[m]).map((m) => ({ mode: m, ...out[m] }));
}

/** Perkiraan ms ke level berikutnya dari laju naik level teramati. null = belum bisa diperkirakan. */
export const etaNext = (h, now) =>
  h?.msPerLevel && h.lastLevelAt ? Math.max(0, h.msPerLevel - (now - h.lastLevelAt)) : null;

/** CSV riwayat per akun per hari (dibuat di browser dari /api/history + /api/state). */
export function historyCsv(hist, accounts) {
  const q = (v) => (/[",\n;]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
  const lines = [['akun', 'mode', 'level', 'pangkat', 'tanggal', 'main', 'menang', 'rata_peringkat'].join(',')];
  for (const a of accounts) {
    const h = hist?.byNick?.[a.nick];
    for (const [day, d] of Object.entries(h?.days ?? {}).sort()) {
      const row = [a.nick, a.mode, a.profile?.level ?? '', a.profile?.job ?? '', day, d.played, d.wins];
      row.push(d.ranked ? (d.rankSum / d.ranked).toFixed(2) : '');
      lines.push(row.map(q).join(','));
    }
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Tambah satu sampel kekayaan bersih ke lintasan game berjalan (satu titik per ronde, nilai terakhir menang).
 * Game baru (susunan pemain berubah) = lintasan baru. Mengembalikan objek baru bila berubah, selain itu yang lama.
 * @param {{ key: string, points: Array<object> }|null} prev
 * @param {object|null} tb snapshot meja
 */
export function pushTrajectory(prev, tb) {
  if (!tb?.players?.length || tb.round == null) return prev;
  const gameKey = tb.players
    .map((p) => p.id)
    .sort()
    .join('|');
  const base = prev?.key === gameKey ? prev : { key: gameKey, points: [] };
  const point = { round: tb.round };
  for (const p of tb.players) point[p.id] = p.bankrupt ? 0 : p.netWorth;
  const last = base.points.at(-1);
  if (last && last.round === tb.round) {
    if (JSON.stringify(last) === JSON.stringify(point)) return base;
    return { key: gameKey, points: [...base.points.slice(0, -1), point] };
  }
  if (last && tb.round < last.round) return { key: gameKey, points: [point] };
  return { key: gameKey, points: [...base.points, point] };
}

/**
 * Perkiraan peluang juara per pemain (0..1) dari data yang terlihat semua pemain: porsi kekayaan bersih
 * dipangkatkan, makin tajam saat sisa ronde menipis. Mode Ronde: Kas Negara ikut diperingkat sebagai pesaing ('state').
 * ponytail: heuristik pangkat, bukan simulasi; upgrade ke Monte Carlo sisa game bila perlu lebih akurat.
 * @param {object|null} tb snapshot meja
 * @returns {Array<{id: string, name: string, chance: number}>} urut peluang terbesar
 */
export function winChances(tb) {
  const alive = (tb?.players ?? []).filter((p) => !p.bankrupt);
  const rows = alive.map((p) => ({ id: p.id, name: p.name, worth: Math.max(0, p.netWorth ?? 0) }));
  if (tb?.gameMode === 'ronde' && tb.treasury > 0) rows.push({ id: 'state', name: 'Negara', worth: tb.treasury });
  if (!rows.length) return [];
  if (tb?.phase === 'game_over') {
    const top = Math.max(...rows.map((r) => r.worth));
    return rows.map((r) => ({ ...r, chance: r.worth === top ? 1 : 0 })).sort((a, b) => b.chance - a.chance);
  }
  // Bobot = kekayaan^k: k naik dari 1 (awal game, sebanding kekayaan) ke 5 (ronde terakhir, pemimpin dominan).
  // Contoh 31,9 jt vs 22,6 jt: awal ±59% : 41%, ronde akhir ±85% : 15% (dua pemain).
  const total = tb?.maxRounds > 0 ? tb.maxRounds : 20;
  const left = Number.isFinite(tb?.roundsLeft) ? Math.max(0, tb.roundsLeft) : total;
  const k = 1 + 4 * (1 - Math.min(1, left / total));
  const top = Math.max(...rows.map((r) => r.worth)) || 1;
  const w = rows.map((r) => (r.worth / top) ** k);
  const sum = w.reduce((s, x) => s + x, 0) || 1;
  return rows.map((r, i) => ({ id: r.id, name: r.name, chance: w[i] / sum })).sort((a, b) => b.chance - a.chance);
}
