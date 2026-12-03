#!/usr/bin/env node
// Playwright runner: menjalankan bot untuk beberapa akun (milik sendiri) di profil Chromium terpisah.
import {
  appendFile,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOT_FIELDS, accountConfig, editConfig, planRun, withNicks } from './accounts.js';
import { accountPatch, planGame } from '../core/host-plan.js';
import {
  achievementsView,
  beatNegaraStats,
  parseLevel,
  parseNick,
  profilesView,
  startDashboard,
  summarizeHistory,
  tallyGame,
} from './dashboard.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SITE = 'https://mainwarga62.id';
const PROFILES = join(ROOT, '.runner-profiles');
// Rekaman sesi (JSONL, satu baris per event bot) untuk analisis & tuning strategi. Hanya data yang juga
// terlihat pemain (snapshot meja sudah tanpa seed/rng). Folder ini di-.gitignore.
const LOGS = join(ROOT, '.runner-logs');
let logFile = null;
const lastDecision = new Map();
let lastTableKey = '';
function record(nick, ev) {
  if (!logFile) return;
  let row = ev;
  if (ev.type === 'status') {
    // Status datang tiap ~1,5 dtk: simpan hanya keputusan baru (per akun) dan meja sekali per giliran (global).
    const decisions = (ev.decisions ?? []).filter((d) => d.ts > (lastDecision.get(nick) ?? 0));
    if (decisions.length) lastDecision.set(nick, decisions.at(-1).ts);
    const t = ev.table;
    const key = t ? `${t.round}:${t.currentPlayer}:${t.phase}` : '';
    const table = t && key !== lastTableKey ? t : undefined;
    if (table) lastTableKey = key;
    if (!decisions.length && !table) return;
    // insight.mode hanya membedakan grind/arena; mode sebenarnya (normal/arena/grind) dari config akun.
    row = { type: 'status', ts: ev.ts, mode: dash.get(nick)?.mode || ev.insight?.mode, decisions, table };
  }
  // ponytail: append tanpa rotasi; satu file per `run`. Tambah rotasi kalau sesi berjalan berhari-hari.
  appendFile(logFile, JSON.stringify({ ...(nick ? { nick } : {}), ...row, ts: row.ts || Date.now() }) + '\n', () => {});
}
const BOT_JS = join(ROOT, 'dist', 'bot.js');
const CHROME_ARGS = [
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
];
const LOW_GRAPHICS = `try {
  const k = 'warga62:grafis';
  const cur = JSON.parse(localStorage.getItem(k) || 'null');
  const state = { ...(cur && cur.state), quality: 'ringan', maxDpr: 1, shadows: false, ambient: false, showFps: false };
  localStorage.setItem(k, JSON.stringify({ state, version: 2 }));
} catch (e) {}`;
const COLORS = [36, 33, 35, 32, 34, 31, 96, 93];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let shuttingDown = false;
const stopWaiters = new Set();
/** Daftarkan fungsi yang dipanggil saat Ctrl+C. Mengembalikan fungsi untuk melepas pendaftaran. */
function onShutdown(fn) {
  if (shuttingDown) {
    fn();
    return () => {};
  }
  stopWaiters.add(fn);
  return () => stopWaiters.delete(fn);
}

// ---- util ------------------------------------------------------------------
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[key] = true;
      else {
        out[key] = next;
        i++;
      }
    } else out._.push(a);
  }
  return out;
}

function safeDir(nick) {
  return String(nick).replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch (_e) {}
  // Fallback: hormati NODE_PATH (ESM tidak membacanya secara bawaan).
  const paths = (process.env.NODE_PATH || '').split(':').filter(Boolean);
  const req = createRequire(join(ROOT, 'package.json'));
  for (const p of paths) {
    try {
      return req(req.resolve('playwright', { paths: [p] }));
    } catch (_e) {}
  }
  throw new Error('Playwright belum terpasang. Jalankan: npm ci && npx playwright install chromium');
}

function paint(i, text) {
  return `\x1b[${COLORS[i % COLORS.length]}m${text}\x1b[0m`;
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`Tidak bisa membaca ${file}: ${e.message}`);
  }
}

// ---- login -----------------------------------------------------------------
async function cmdLogin(args) {
  const nick = args.account;
  if (!nick || nick === true) throw new Error('Pakai: login --account <nick>');
  const { chromium } = await loadPlaywright();
  const dir = join(PROFILES, safeDir(nick));
  console.log(
    `Membuka browser untuk akun "${nick}". Login manual di jendela yang muncul, lalu keluar dari browser (macOS: Cmd+Q, bukan hanya tutup jendela).`,
  );
  console.log(`Profil disimpan di ${dir} (berisi cookie login, jangan dibagikan).`);
  // Login dibuka di Chromium biasa (tanpa dikendalikan Playwright/CDP). Google & Discord menolak login
  // dari browser yang sedang diotomasi ("browser ini tidak aman"). Ini bukan penyamaran: saat login
  // memang tidak ada otomasi, manusia yang mengetik. Cookie tersimpan di profil yang sama untuk `run`.
  const { spawn } = await import('node:child_process');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(dir, { recursive: true });
  // --use-mock-keychain & --password-store=basic: Playwright memakai flag yang sama saat `run`. Tanpa ini
  // cookie dienkripsi dengan Keychain macOS asli dan tidak bisa dibaca oleh `run` (akun terlihat logout).
  const loginArgs = [`--user-data-dir=${dir}`, '--no-first-run', '--use-mock-keychain', '--password-store=basic'];
  const child = spawn(chromium.executablePath(), [...loginArgs, `${SITE}/`], {
    stdio: 'ignore',
  });
  onShutdown(() => child.kill());
  await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', resolve);
  });
  console.log('Profil tersimpan.');
}

// ---- nick asli ---------------------------------------------------------------
// Nama akun di config = label profil (tetap). Nick di game boleh berganti kapan saja: dibaca dari kartu profil
// (yang juga terlihat pemain), disimpan di folder profil, lalu config semua akun diperbarui tanpa restart.
/** label -> nick asli */
const nicks = new Map();
const NICK_FILE = 'w62-nick.txt';
function loadNicks(accounts) {
  for (const a of accounts) {
    try {
      const n = readFileSync(join(PROFILES, safeDir(a), NICK_FILE), 'utf8');
      if (n) nicks.set(a, n);
    } catch {}
  }
}
/** Config akun dengan nick asli semua akun yang sudah diketahui, plus rencana game ini (achieve / beatNegara). */
const liveConfig = (cfg) =>
  withNicks({ ...cfg, ...accountPatch(gamePlan, cfg.myName, cfg.mode, cfg.role === 'host') }, nicks);

// ---- profil & pencapaian (event `profile` / `achievement`), disimpan lintas restart -------------------------
// .runner-logs/profiles.json: { accounts: { label: { profile, achievements: [event], at } }, gameIndex }.
const PROFILE_FILE = join(LOGS, 'profiles.json');
let store = { accounts: {}, gameIndex: 0 };
function loadStore() {
  try {
    const s = JSON.parse(readFileSync(PROFILE_FILE, 'utf8'));
    if (s && typeof s === 'object') store = { accounts: s.accounts ?? {}, gameIndex: s.gameIndex ?? 0 };
  } catch {}
}
let storeTimer = null;
function saveStore() {
  // ponytail: tulis atomik dengan jeda 2 dtk (event profil jarang); file kecil, tanpa rotasi.
  clearTimeout(storeTimer);
  storeTimer = setTimeout(() => {
    try {
      writeFileSync(`${PROFILE_FILE}.tmp`, JSON.stringify(store));
      renameSync(`${PROFILE_FILE}.tmp`, PROFILE_FILE);
    } catch (e) {
      console.error(`Gagal menyimpan ${PROFILE_FILE}: ${e.message}`);
    }
  }, 2000);
}
function storeEvent(label, ev) {
  const a = (store.accounts[label] ??= { profile: null, achievements: [], at: null });
  if (ev.type === 'profile') Object.assign(a, { profile: ev, at: ev.ts || Date.now() });
  else {
    a.achievements.push(ev);
    if (a.achievements.length > 200) a.achievements.shift();
  }
  saveStore();
}

// ---- rencana per game (mode achieve & Kejar kalahkan Negara) -------------------------------------------------
/** Rencana game yang sedang/akan dimainkan: { gameIndex, achievePlan, beatNegara, at }. */
let gamePlan = null;
/** Rencana game yang baru selesai (game_over akun lain bisa datang setelah rencana baru dihitung). */
let prevPlan = null;
/** Riwayat undian beatNegara (game mana yang aktif), maks 200. */
const beatLog = [];
let plannedAt = 0;
/** Hitung rencana game berikutnya dan kirim ke semua halaman (berlaku di game berikutnya; dipanggil di game_over). */
function planNextGame() {
  if (!current) return;
  // game_over datang dari tiap akun hampir bersamaan: satu rencana per game.
  if (Date.now() - plannedAt < 60_000 && gamePlan) return;
  plannedAt = Date.now();
  prevPlan = gamePlan;
  const target = current.shared.achieveTarget;
  const prevRoom = gamePlan?.achievePlan?.room ?? null;
  gamePlan = {
    ...planGame({
      cfg: current.shared,
      modes: current.modes,
      profile: store.accounts[target]?.profile ?? null,
      gameIndex: store.gameIndex++,
      prevRoom,
    }),
    at: Date.now(),
  };
  saveStore();
  const p = gamePlan.achievePlan;
  if (p) {
    console.log(
      `Rencana pencapaian game #${gamePlan.gameIndex}: ${p.focus.join(', ') || '-'} (peta ${p.room.map ?? '-'})`,
    );
  }
  if (gamePlan.beatNegara) {
    beatLog.push({ ts: gamePlan.at, gameIndex: gamePlan.gameIndex, nick: gamePlan.beatNegara });
    if (beatLog.length > 200) beatLog.shift();
    remember(gamePlan.beatNegara, 'Game berikutnya: kejar kalahkan Negara.');
  }
  record(null, { type: 'plan', ts: gamePlan.at, ...gamePlan });
  for (const d of dash.values()) {
    if (d.page && !d.page.isClosed() && d.cfg) {
      d.page.evaluate((c) => window.__w62Control?.('config', c), liveConfig(d.cfg)).catch(() => {});
    }
  }
}
function learnNick(label, nick) {
  if (!nick || nicks.get(label) === nick) return;
  const old = nicks.get(label);
  nicks.set(label, nick);
  try {
    writeFileSync(join(PROFILES, safeDir(label), NICK_FILE), nick);
  } catch {}
  const shown = JSON.stringify(nick);
  remember(label, old ? `Nick berubah: ${JSON.stringify(old)} → ${shown}.` : `Nick terbaca: ${shown}.`);
  console.log(`[${label}] nick ${shown}`);
  // Kirim config baru ke semua halaman (undangan host & pengaman pemain asing memakai nick terbaru).
  for (const d of dash.values()) {
    if (d.page && !d.page.isClosed() && d.cfg) {
      d.page.evaluate((c) => window.__w62Control?.('config', c), liveConfig(d.cfg)).catch(() => {});
    }
  }
}

// ---- run -------------------------------------------------------------------
/** Config run aktif: { file, raw, shared, modes }. Diganti saat disimpan dari dashboard; dipakai saat browser (re)start. */
let current = null;

// ---- dashboard (pemantauan + kontrol runner; tanpa aksi game) ------------------
/** nick -> { mode, role, state, paused, stale, logs, status, table, shot, page, restart } */
const dash = new Map();
/** Log gabungan semua akun untuk feed dashboard (ring buffer). */
const feed = [];
let dashPolledAt = 0;
const SHOT_MS = 2500;
const STARTED_AT = Date.now();

// ---- riwayat lintas sesi (dari .runner-logs) ---------------------------------
/** Event game_over & level semua sesi (ringkas), urut waktu. Sesi lama dimuat di latar saat start. */
const history = [];
let historyLoading = true;
let historyCache = null;
const historyRow = (nick, ev) =>
  ev.type === 'level'
    ? { nick, ts: ev.ts, type: 'level', level: ev.level }
    : {
        nick,
        ts: ev.ts,
        type: 'game_over',
        round: ev.round,
        ranking: ev.ranking,
        standings: ev.standings,
        treasury: ev.treasury ?? null,
        beatNegara: ev.beatNegara === true,
      };
async function loadHistory() {
  const files = readdirSync(LOGS)
    .filter((f) => /^sesi-.*\.jsonl$/.test(f) && join(LOGS, f) !== logFile)
    .sort();
  const old = [];
  for (const f of files) {
    const lines = createInterface({ input: createReadStream(join(LOGS, f)), crlfDelay: Infinity });
    for await (const line of lines) {
      // Saring murah dulu: file bisa puluhan MB (status), yang dibutuhkan hanya game_over & level.
      if (!line.includes('"type":"game_over"') && !line.includes('"type":"level"')) continue;
      try {
        const ev = JSON.parse(line);
        if (ev.nick && typeof ev.ts === 'number') old.push(historyRow(ev.nick, ev));
      } catch {}
    }
  }
  history.unshift(...old.sort((a, b) => a.ts - b.ts));
  historyLoading = false;
  historyCache = null;
}
function getHistory() {
  // ponytail: dihitung ulang paling sering tiap 15 dtk; ~ribuan baris, cukup cepat tanpa indeks.
  if (!historyCache || Date.now() - historyCache.now > 15000) {
    historyCache = { ...summarizeHistory(history), loading: historyLoading };
  }
  return historyCache;
}

function remember(nick, line, kind = 'info') {
  const d = dash.get(nick);
  if (!d) return;
  d.logs.push(line);
  if (d.logs.length > 20) d.logs.shift();
  feed.push({ ts: Date.now(), nick, kind, msg: line });
  if (feed.length > 200) feed.shift();
}

function dashState() {
  let table = null;
  const accounts = [...dash].map(([nick, d]) => {
    if (d.table && (!table || d.table.ts > table.ts)) table = d.table;
    let path = null;
    try {
      path = d.page && !d.page.isClosed() ? new URL(d.page.url()).pathname : null;
    } catch {}
    const { mode, role, state, paused, stale, logs, status, profile, levelStart, games, headless } = d;
    const hasShot = Boolean(d.shot);
    return {
      nick,
      name: nicks.get(nick) || nick,
      mode,
      role,
      state,
      paused,
      stale,
      path,
      logs,
      status,
      profile,
      levelStart,
      games,
      hasShot,
      headless,
    };
  });
  const roster = current?.accounts ?? [];
  return {
    now: Date.now(),
    startedAt: STARTED_AT,
    idle,
    roster,
    forceHeadful: Boolean(launch?.forceHeadful),
    stopPending,
    applyPending,
    accounts,
    table,
    feed: feed.slice(-80),
  };
}

/** Dashboard: bot belum/tidak dijalankan (menunggu tombol "Mulai bot"). Dashboard tetap hidup. */
let idle = false;

// Berhenti halus: tunggu game yang sedang berjalan selesai (event game_over), baru tutup browser.
let stopPending = false;
const STOP_FALLBACK_MS = 2 * 60 * 60 * 1000; // ponytail: kalau game_over tak pernah datang, paksa setelah 2 jam
let stopTimer = null;

/** Ada game berjalan? Dari snapshot meja terbaru (≤ 60 dtk) yang fasenya bukan game_over. */
function gameRunning() {
  const t = dashState().table;
  return Boolean(t && Date.now() - t.ts < 60_000 && t.data?.phase && t.data.phase !== 'game_over');
}

/** `botsOnly` (tombol dashboard): tutup browser bot saja, dashboard tetap hidup. Ctrl+C = keluar penuh. */
let stopBotsOnly = false;
function stopAfterGame(botsOnly = false) {
  if (shuttingDown || stopPending) return;
  if (!gameRunning()) {
    console.log('\nTidak ada game berjalan; berhenti sekarang.');
    return botsOnly ? stopBots() : shutdown();
  }
  stopBotsOnly = botsOnly;
  stopPending = true;
  console.log('\nAkan berhenti setelah game ini selesai. Ctrl+C lagi = paksa berhenti sekarang.');
  stopTimer = setTimeout(() => (stopBotsOnly ? stopBots() : shutdown()), STOP_FALLBACK_MS);
  stopTimer.unref();
}

function cancelStop() {
  if (!stopPending || shuttingDown) return;
  stopPending = false;
  clearTimeout(stopTimer);
  console.log('Berhenti setelah game dibatalkan; bot lanjut main.');
}

// Pengaturan baru diterapkan dengan merestart akun yang confignya berubah, hanya di antara game. Mengganti
// config di tengah game bisa membuat akun dianggap AFK/keluar, jadi saat game berjalan ditunda sampai game_over.
let applyPending = false;
function applyStaleConfig(atGameOver = false) {
  const stale = [...dash].filter(([, d]) => d.stale);
  if (!stale.length) return (applyPending = false);
  // Saat game_over snapshot meja bisa belum berganti fase (dikirim tiap ~1,5 dtk): jangan cek ulang.
  if (!atGameOver && gameRunning()) {
    if (!applyPending) console.log('Pengaturan baru akan diterapkan setelah game ini selesai.');
    applyPending = true;
    return;
  }
  applyPending = false;
  // Host berganti = semua akun ikut restart (room baru dibuat host baru).
  for (const [nick, d] of stale) {
    remember(nick, 'Menerapkan pengaturan baru (restart akun ini).');
    d.wantNew = true;
    d.restart?.('pengaturan baru');
  }
}

/** Perintah dari dashboard. Semuanya kontrol runner/loop bot; tidak ada yang menekan tombol game. */
/** Tutup semua browser bot tapi biarkan dashboard hidup (bisa diatur lalu "Mulai bot" lagi). */
function stopBots() {
  stopPending = false;
  clearTimeout(stopTimer);
  idle = true;
  console.log('Bot dihentikan; dashboard tetap jalan. Tekan "Mulai bot" di dashboard untuk main lagi.');
  for (const d of dash.values()) {
    d.wantNew = true; // "Mulai bot" berikutnya memakai pengaturan terbaru
    d.restart?.('dihentikan dari dashboard');
  }
}

/** Jalankan akun yang dicentang "Ikut main" (dari dashboard). */
async function startBots() {
  if (!launch || shuttingDown) return;
  idle = false;
  console.log(`Mulai bot: ${current.accounts.join(', ')}.`);
  // Bot baru saja dihentikan: tunggu browser lama tertutup (maks 20 dtk) supaya profil tidak dipakai dua kali.
  for (let i = 0; i < 40 && current.accounts.some((a) => supervising.has(a) && dash.get(a)?.state !== 'online'); i++) {
    await sleep(500);
  }
  startMissing();
}

function control(nick, cmd) {
  if (cmd === 'start') return startBots();
  if (cmd === 'stopBots') return stopBots();
  if (cmd === 'applyConfig') return applyStaleConfig(false);
  if (cmd === 'stop') return shuttingDown || shutdown();
  if (cmd === 'stopAfterGame') return stopAfterGame(true);
  if (cmd === 'cancelStop') return cancelStop();
  const d = dash.get(nick);
  if (!d) return;
  const live = d.page && !d.page.isClosed() ? d.page : null;
  if (cmd === 'pause' || cmd === 'resume') {
    d.paused = cmd === 'pause';
    remember(nick, d.paused ? 'Dashboard: bot dijeda.' : 'Dashboard: bot dilanjutkan.');
    live?.evaluate((c) => window.__w62Control?.(c), cmd).catch(() => {});
  } else if (cmd === 'restart') {
    remember(nick, 'Dashboard: restart browser.');
    d.wantNew = true;
    d.restart?.('diminta dashboard');
  } else if (cmd === 'reload') {
    remember(nick, 'Dashboard: muat ulang halaman.');
    live?.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  }
}

function printEvent(idx, nick, ev) {
  if (ev.type === 'game_over') {
    // Undian beatNegara & fokus game yang baru selesai menurut runner (akun lain bisa memicu rencana baru lebih dulu).
    const ended = Date.now() - plannedAt < 60_000 && prevPlan ? prevPlan : gamePlan;
    ev = { ...ev, beatNegara: ended?.beatNegara === nick, focus: ended?.achievePlan?.focus ?? null };
  }
  record(nick, ev);
  // Game selesai: berhenti sebelum host sempat menekan "Main lagi" (host menunggu semua akun + jeda dulu).
  if (ev.type === 'game_over' && stopPending && !shuttingDown) {
    console.log('Game selesai; berhenti sesuai permintaan.');
    if (stopBotsOnly) stopBots();
    else shutdown();
  } else if (ev.type === 'game_over' && applyPending) applyStaleConfig(true);
  if (ev.type === 'profile' || ev.type === 'achievement') storeEvent(nick, ev);
  if (ev.type === 'game_over') planNextGame();
  if (ev.type === 'game_over' && dash.has(nick)) {
    tallyGame(dash.get(nick).games, nicks.get(nick) || nick, ev);
    history.push(historyRow(nick, { ...ev, ts: ev.ts || Date.now() }));
    historyCache = null;
  }
  const tag = paint(idx, `[${nick}]`);
  const t = new Date(ev.ts || Date.now()).toLocaleTimeString('id-ID', { hour12: false });
  if (ev.type === 'status') {
    const d = dash.get(nick);
    if (d) {
      const { table, ...status } = ev;
      d.status = status;
      if (table) d.table = { ts: ev.ts || Date.now(), data: table };
    }
    if (process.env.W62_VERBOSE) console.log(`${tag} ${t} status ${JSON.stringify(ev)}`);
    return;
  }
  const msg = ev.msg ?? ev.message ?? JSON.stringify(ev);
  const kind = ev.type === 'log' ? ev.level || 'info' : ev.type;
  const mark = ev.type === 'error' || kind === 'error' ? '\x1b[31m' + kind + '\x1b[0m' : kind;
  console.log(`${tag} ${t} ${mark} ${msg}`);
  remember(nick, `${t} ${kind} ${msg}`, kind);
}

/** Simpan isian Pengaturan dashboard: validasi seperti startup, tulis atomik, berlaku saat browser restart. */
function saveConfig(patch) {
  const { config, errors, notes = [] } = editConfig(current.raw, patch);
  if (errors.length) return { errors };
  const tmp = `${current.file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(config, null, 2)}\n`);
  renameSync(tmp, current.file);
  const { accounts, shared, modes } = planRun(config);
  current = { ...current, raw: config, accounts, shared, modes };
  let hot = false;
  for (const [nick, d] of dash) {
    if (!current.accounts.includes(nick)) {
      d.stale = d.state !== 'berhenti';
      if (d.stale) remember(nick, 'Tidak ikut main lagi; berhenti setelah pengaturan diterapkan.');
      continue;
    }
    const cfg = accountConfig(shared, nick, modes[nick]);
    // Hanya target pencapaian / Kejar kalahkan Negara yang berubah: tanpa restart. Nilai baru baru dipakai bot lewat
    // rencana game (gamePlan, dihitung saat game_over), jadi game yang sedang berjalan tidak berubah.
    const cold = (c) => JSON.stringify({ ...c, ...Object.fromEntries(HOT_FIELDS.map((k) => [k, 0])), achieveRole: 0 });
    const hotOnly = d.running && cold(cfg) === cold(JSON.parse(d.running)) && JSON.stringify(cfg) !== d.running;
    // Bot sedang dihentikan: pengaturan baru langsung dipakai saat "Mulai bot", tidak perlu ditandai.
    const windowChanged = d.headless !== undefined && d.headless !== headlessNow();
    d.stale = !idle && !hotOnly && (JSON.stringify(cfg) !== d.running || windowChanged);
    if (hotOnly) {
      Object.assign(d, { cfg, running: JSON.stringify(cfg) });
      d.setCfg?.(cfg);
      remember(nick, 'Target/Kejar Negara disimpan; berlaku mulai game berikutnya.');
      hot = true;
    }
    if (d.stale) remember(nick, 'Pengaturan disimpan; berlaku setelah restart akun ini.');
  }
  // Tidak ada game berjalan: rencana game berikutnya langsung dihitung ulang dengan setelan baru.
  if (hot && !gameRunning()) {
    plannedAt = 0;
    store.gameIndex = Math.max(0, store.gameIndex - 1);
    planNextGame();
  }
  // Akun yang baru dicentang langsung dijalankan: ia hanya menunggu di beranda sampai host (setelah restart) mengundang.
  startMissing();
  return { errors: [], notes };
}

/** Peluncur akun (diisi cmdRun) supaya akun yang dicentang "ikut main" dari dashboard bisa dijalankan. */
let launch = null;
const tasks = [];
/** Akun dengan pengawas (superviseAccount) yang masih hidup: satu folder profil = satu browser, tidak boleh ganda. */
const supervising = new Set();
const notRunning = (acc) => !supervising.has(acc);
/** Headless dari config terbaru (bisa diubah di dashboard); flag --headful selalu menampilkan jendela. */
const headlessNow = () => (launch.forceHeadful ? false : current.raw.headless !== false);
function startAccount(acc) {
  if (supervising.has(acc)) return; // pengawas lama masih menutup browser: jangan buka profil yang sama dua kali
  supervising.add(acc);
  const i = launch.all.indexOf(acc);
  tasks.push(superviseAccount(launch.pw, acc, i < 0 ? 0 : i, launch.botSource).finally(() => supervising.delete(acc)));
}
let starting = false;
async function startMissing() {
  if (!launch || shuttingDown || idle || starting) return;
  starting = true;
  try {
    await startList();
  } finally {
    starting = false;
  }
}
async function startList() {
  // Guest dulu, host terakhir (jeda 2 detik) supaya guest sudah menunggu saat host mengundang.
  const list = current.accounts.filter(notRunning);
  const host = current.raw.hostName;
  for (const acc of [...list.filter((a) => a !== host), ...list.filter((a) => a === host)]) {
    if (shuttingDown || idle) break;
    if (supervising.has(acc)) continue; // sudah dijalankan pemanggil lain
    console.log(`Menjalankan akun ${acc} (ikut main).`);
    startAccount(acc);
    await sleep(2000);
  }
}

async function superviseAccount(pw, account, idx, botSource) {
  const dir = join(PROFILES, safeDir(account));
  const d = { mode: '', role: '', state: 'memulai', paused: false, stale: false, logs: [], status: null };
  Object.assign(d, { table: null, shot: null, page: null, restart: null, profile: null, levelStart: null });
  d.games = { played: 0, wins: 0, rankSum: 0, ranked: 0, last: null };
  dash.set(account, d);
  const tag = (m) => {
    console.log(`${paint(idx, `[${account}]`)} ${m}`);
    remember(account, m);
  };
  const guard = (code) => `if (location.origin === ${JSON.stringify(SITE)}) {\n${code}\n}`;
  let attempt = 0;
  let userClosed = false;
  let cfg = null;

  while (!shuttingDown && !idle && !userClosed && current.accounts.includes(account)) {
    // Config dari dashboard hanya dipakai saat restart yang diminta pengguna; pemulihan crash memakai config lama
    // supaya perubahan tidak pernah berlaku otomatis di tengah game.
    if (!cfg || d.wantNew) {
      cfg = accountConfig(current.shared, account, current.modes[account]);
      Object.assign(d, { mode: cfg.mode, role: cfg.role, stale: false, running: JSON.stringify(cfg), cfg });
    }
    d.wantNew = false;
    const headless = headlessNow();
    d.headless = headless;
    let ctx;
    let lastEvent = Date.now();
    let restart;
    const needRestart = new Promise((r) => (restart = r));
    d.setCfg = (c) => (cfg = c);
    d.restart = restart;
    let closing = false;
    // Daftar SEBELUM membuka browser (Ctrl+C saat launch/goto tetap terdengar) dan lepas di finally
    // supaya tiap restart tidak menumpuk waiter.
    const unsubscribe = onShutdown(() => restart('shutdown'));
    try {
      ctx = await pw.chromium.launchPersistentContext(dir, {
        // Wajib Chromium penuh (binary yang sama dengan `login`). Headless bawaan Playwright memakai
        // chrome-headless-shell yang tidak bisa membaca cookie profil itu dan malah menghapusnya (akun logout).
        channel: 'chromium',
        headless,
        viewport: { width: 1280, height: 900 },
        args: CHROME_ARGS,
      });
      await ctx.exposeBinding('__w62Emit', (_src, ev) => {
        lastEvent = Date.now();
        attempt = 0;
        if (ev && typeof ev === 'object') printEvent(idx, account, ev);
      });
      // Status jeda dari dashboard dibaca bot saat halaman dimuat (bertahan lintas reload/restart).
      await ctx.exposeBinding('__w62Paused', () => d.paused);
      // Config dengan nick terbaru dibaca bot tiap halaman dimuat (init script di bawah hanya berisi nick saat launch).
      await ctx.exposeBinding('__w62LiveConfig', () => liveConfig(cfg));
      // Hemat CPU/GPU (tidak ada yang menonton layar headless): pakai setelan grafis "Ringan" milik game sendiri
      // (Pengaturan > Grafis: tanpa bayangan/antialias, resolusi 1x, lingkungan diam). Sama dengan pemain yang
      // memilihnya di menu; tidak menyentuh aturan atau aksi game. Matikan dengan "lowGraphics": false.
      if (current.raw.lowGraphics !== false) await ctx.addInitScript({ content: guard(LOW_GRAPHICS) });
      await ctx.addInitScript({ content: guard(`window.__W62_CONFIG__ = ${JSON.stringify(liveConfig(cfg))};`) });
      await ctx.addInitScript({ content: guard(botSource) });
      // Headful: jendela/halaman yang ditutup pengguna berarti "hentikan akun ini", bukan crash.
      // Headless tidak punya jendela, jadi penutupan di sana tetap dianggap gangguan dan di-restart.
      const closedByUser = (why) => {
        if (closing) return; // runner sendiri yang menutup (restart)
        if (!headless) userClosed = true;
        restart(why);
      };
      ctx.on('close', () => closedByUser('context ditutup'));
      const page = ctx.pages()[0] || (await ctx.newPage());
      page.on('crash', () => restart('halaman crash'));
      page.on('close', () => closedByUser('halaman ditutup'));
      d.page = page;

      for (let n = 0; !shuttingDown; n++) {
        try {
          await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
          break;
        } catch (e) {
          if (shuttingDown) break;
          const wait = Math.min(60000, 2000 * 2 ** n);
          tag(`Gagal membuka situs (${e.message.split('\n')[0]}). Coba lagi ${Math.round(wait / 1000)} dtk.`);
          await sleep(wait);
        }
      }

      d.state = 'online';
      // Screenshot hanya bila ada tab dashboard yang polling <10 dtk terakhir (tab ditutup = tanpa biaya).
      // Jendela terlihat (headful): tanpa screenshot berkala. Tiap screenshot memaksa Chromium menggambar ulang
      // halaman sehingga jendela game berkedip; jendelanya sendiri sudah bisa ditonton.
      d.shot = null;
      let shooting = false;
      const shotTimer = setInterval(async () => {
        if (!headless || shooting || Date.now() - dashPolledAt > 10000 || page.isClosed()) return;
        shooting = true;
        d.shot = await page.screenshot({ type: 'jpeg', quality: 50 }).catch(() => d.shot);
        shooting = false;
      }, SHOT_MS);
      // Level & pangkat: teks kartu profil di / dan /online (sama dengan yang dilihat pemain). Hanya membaca.
      const readProfile = async () => {
        if (page.isClosed()) return;
        const spans = await page.$$eval('a[href="/profil"] span', (s) => s.map((x) => x.textContent)).catch(() => null);
        learnNick(account, parseNick(spans));
        const p = parseLevel(spans);
        if (!p) return;
        d.levelStart ??= p.level;
        if (d.profile && p.level > d.profile.level) tag(`Naik ke level ${p.level} (${p.job}).`);
        if (d.profile?.level !== p.level) {
          const ev = { type: 'level', ts: Date.now(), level: p.level, job: p.job };
          record(account, ev);
          history.push(historyRow(account, ev));
          historyCache = null;
        }
        d.profile = { ...p, at: Date.now() };
      };
      const levelTimer = setInterval(readProfile, 20000);
      page.waitForSelector('a[href="/profil"] span', { timeout: 30000 }).then(readProfile, () => {});
      const watchdogMs = cfg.timing.watchdogMs;
      const timer = setInterval(() => {
        // Bot dijeda = sengaja diam, bukan macet.
        if (d.paused) lastEvent = Date.now();
        else if (Date.now() - lastEvent > watchdogMs) {
          // Di /room/ muat ulang room yang sama: pindah ke / melepas kursi di game yang berjalan.
          const inRoom = /\/room\//.test(page.url());
          tag(
            `Tidak ada event ${Math.round((Date.now() - lastEvent) / 1000)} dtk, memuat ulang ${inRoom ? 'room' : 'ke /'}.`,
          );
          lastEvent = Date.now();
          const nav = inRoom
            ? page.reload({ waitUntil: 'domcontentloaded' })
            : page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' });
          nav.catch(() => {});
        }
      }, 60000);
      const reason = await needRestart;
      clearInterval(timer);
      clearInterval(shotTimer);
      clearInterval(levelTimer);
      if (userClosed) tag(`Jendela ditutup pengguna (${reason}); akun ini berhenti.`);
      else if (!shuttingDown) tag(`Restart: ${reason}.`);
    } catch (e) {
      tag(`Error: ${e.message.split('\n')[0]}`);
    } finally {
      unsubscribe();
      d.state = 'restart';
      d.page = null;
      closing = true;
      if (ctx) await ctx.close().catch(() => {});
    }
    if (shuttingDown || idle || userClosed || !current.accounts.includes(account)) break;
    attempt++;
    await sleep(Math.min(60000, 2000 * 2 ** Math.min(attempt, 5)));
  }
  d.state = 'berhenti';
  d.stale = false;
  d.page = null;
  tag(current.accounts.includes(account) ? 'Berhenti.' : 'Berhenti (tidak ikut main).');
}

async function cmdRun(args) {
  mkdirSync(LOGS, { recursive: true });
  logFile = join(LOGS, `sesi-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`);
  const file = resolve(process.cwd(), typeof args.config === 'string' ? args.config : 'runner.config.json');
  if (!existsSync(file)) {
    throw new Error(`File config tidak ditemukan: ${file}. Salin dari src/runner/runner.config.example.json`);
  }
  if (!existsSync(BOT_JS)) throw new Error('dist/bot.js belum ada. Jalankan: npm run build');
  const raw = readJson(file);
  // Validasi config tiap akun SEBELUM membuka browser: config salah = berhenti dengan kode non-nol.
  try {
    current = { file, raw, ...planRun(raw) };
  } catch (e) {
    throw new Error(`Config tidak valid (${file}):\n  ${e.message.split('\n').join('\n  ')}`);
  }
  const { accounts, modes } = current;
  loadNicks(raw.accounts);
  loadStore();
  planNextGame();
  const botSource = readFileSync(BOT_JS, 'utf8');
  const pw = await loadPlaywright();

  // Guest dulu, host terakhir (jeda 2 detik).
  const ordered = [...accounts.filter((a) => a !== raw.hostName), ...accounts.filter((a) => a === raw.hostName)];
  console.log(
    `Menjalankan ${ordered.length} akun (${args.headful || raw.headless === false ? 'jendela terlihat' : 'headless'}). Tekan Ctrl+C untuk berhenti.\nRekaman sesi: ${logFile}`,
  );
  for (const acc of accounts) {
    const nick = nicks.has(acc) ? ` (nick ${JSON.stringify(nicks.get(acc))})` : ' (nick belum terbaca)';
    console.log(`  ${paint(accounts.indexOf(acc), acc)}${nick}: ${modes[acc]}${acc === raw.hostName ? ', host' : ''}`);
  }
  if (!accounts.includes(raw.hostName)) {
    console.log(`  Host ${raw.hostName} dimainkan manual; bot menunggu undangannya.`);
  }
  if (args.dashboard) {
    startDashboard({
      port: args.dashboard === true ? 6262 : Number(args.dashboard),
      getState: dashState,
      getShot: (nick) => dash.get(nick)?.shot ?? null,
      nicks: () => [...dash.keys()],
      onControl: control,
      getConfig: () => ({ ...current.raw, nicks: Object.fromEntries(nicks) }),
      saveConfig,
      onPoll: () => (dashPolledAt = Date.now()),
      getHistory,
      getAchievements: () =>
        achievementsView({ store, target: current.shared.achieveTarget, plan: gamePlan, names: nicks }),
      getProfiles: () =>
        profilesView({
          store,
          accounts: current.raw.accounts,
          names: nicks,
          beatNegara: beatNegaraStats(history, (label) => nicks.get(label) || label),
          beatLog,
          config: {
            achieveTarget: current.shared.achieveTarget,
            beatNegaraAccount: current.shared.beatNegaraAccount,
            beatNegaraChance: current.shared.beatNegaraChance,
          },
        }),
      onClose: onShutdown,
    });
  }
  loadHistory().catch((e) => {
    historyLoading = false;
    console.error(`Gagal membaca riwayat sesi: ${e.message}`);
  });
  launch = {
    pw,
    botSource,
    all: raw.accounts,
    dashboard: Boolean(args.dashboard),
    forceHeadful: Boolean(args.headful),
  };
  // Dengan dashboard: bot belum jalan sampai "Mulai bot" ditekan (atur akun/mode dulu). `--now` = langsung jalan.
  if (args.dashboard && !args.now) {
    idle = true;
    console.log('Dashboard siap. Atur akun di Pengaturan, lalu tekan "Mulai bot".');
  } else {
    for (const acc of ordered) {
      if (shuttingDown) break;
      startAccount(acc);
      await sleep(2000);
    }
  }
  // Dashboard: tetap hidup sampai Ctrl+C. Tanpa dashboard: selama ada akun berjalan.
  const alive = () => args.dashboard || [...dash.values()].some((d) => d.state !== 'berhenti');
  while (!shuttingDown && alive()) await sleep(1000);
  await Promise.all(tasks);
}

// ---- doctor ----------------------------------------------------------------
async function cmdDoctor(args) {
  let ok = true;
  const line = (pass, msg) => {
    if (!pass) ok = false;
    console.log(`${pass ? '[OK]  ' : '[GAGAL]'} ${msg}`);
  };
  const [major, minor] = process.versions.node.split('.').map(Number);
  line(major > 22 || (major === 22 && minor >= 13), `Node ${process.versions.node} (butuh >= 22.13)`);
  try {
    await loadPlaywright();
    line(true, 'Playwright terpasang');
  } catch (e) {
    line(false, e.message);
  }
  line(existsSync(BOT_JS), `dist/bot.js ${existsSync(BOT_JS) ? 'ada' : 'belum ada (jalankan: npm run build)'}`);
  const file = resolve(process.cwd(), typeof args.config === 'string' ? args.config : 'runner.config.json');
  let accounts = [];
  if (existsSync(file)) {
    try {
      accounts = readJson(file).accounts || [];
      line(true, `Config ${file}`);
    } catch (e) {
      line(false, e.message);
    }
  } else {
    console.log(`[info] ${file} belum ada; memeriksa semua folder profil.`);
    accounts = existsSync(PROFILES) ? readdirSync(PROFILES) : [];
  }
  for (const a of accounts) {
    const has = existsSync(join(PROFILES, safeDir(a)));
    line(has, `Profil "${a}" ${has ? 'ada' : `belum ada (jalankan: npm run runner -- login --account ${a})`}`);
  }
  process.exitCode = ok ? 0 : 1;
}

// ---- main ------------------------------------------------------------------
const HELP = `Pemakaian:
  node src/runner/cli.js login --account <nick>
  node src/runner/cli.js run --config runner.config.json [--headful] [--dashboard [port]] [--now]
  node src/runner/cli.js doctor [--config runner.config.json]`;

function shutdown() {
  if (shuttingDown) process.exit(130);
  shuttingDown = true;
  console.log('\nMenutup browser...');
  for (const fn of stopWaiters) fn();
  setTimeout(() => process.exit(0), 8000).unref();
}
// Ctrl+C pertama: berhenti setelah game selesai. Kedua: paksa sekarang. Ketiga: keluar langsung.
process.on('SIGINT', () => (stopPending || shuttingDown || idle || cmd !== 'run' ? shutdown() : stopAfterGame()));

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
const commands = { login: cmdLogin, run: cmdRun, doctor: cmdDoctor };
if (!commands[cmd]) {
  console.log(HELP);
  process.exitCode = cmd ? 1 : 0;
} else {
  commands[cmd](args).catch((e) => {
    console.error(`Error: ${e.message}`);
    process.exitCode = 1;
  });
}
