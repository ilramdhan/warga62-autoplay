#!/usr/bin/env node
// Playwright runner: menjalankan bot untuk beberapa akun (milik sendiri) di profil Chromium terpisah.
import { appendFile, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeConfig, validateConfig } from '../core/config.js';
import { accountModes } from './accounts.js';
import { startDashboard } from './dashboard.js';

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
    row = { type: 'status', ts: ev.ts, mode: ev.insight?.mode, decisions, table };
  }
  // ponytail: append tanpa rotasi; satu file per `run`. Tambah rotasi kalau sesi berjalan berhari-hari.
  appendFile(logFile, JSON.stringify({ nick, ...row, ts: row.ts || Date.now() }) + '\n', () => {});
}
const BOT_JS = join(ROOT, 'dist', 'bot.js');
const CHROME_ARGS = [
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
];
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

// ---- run -------------------------------------------------------------------
function accountConfig(base, account, mode = base.mode) {
  const cfg = structuredClone(base);
  delete cfg.headless;
  cfg.myName = account;
  cfg.mode = mode;
  cfg.role = account === base.hostName ? 'host' : 'guest';
  cfg.enabled = true;
  return normalizeConfig(cfg);
}

// ---- dashboard (pemantauan + kontrol runner; tanpa aksi game) ------------------
/** nick -> { mode, role, state, paused, logs, status, table, shot, page, restart } */
const dash = new Map();
/** Log gabungan semua akun untuk feed dashboard (ring buffer). */
const feed = [];
let dashPolledAt = 0;
const SHOT_MS = 2500;
const STARTED_AT = Date.now();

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
    const { mode, role, state, paused, logs, status } = d;
    return { nick, mode, role, state, paused, path, logs, status, hasShot: Boolean(d.shot) };
  });
  return { now: Date.now(), startedAt: STARTED_AT, accounts, table, feed: feed.slice(-80) };
}

/** Perintah dari dashboard. Semuanya kontrol runner/loop bot; tidak ada yang menekan tombol game. */
function control(nick, cmd) {
  if (cmd === 'stop') return shuttingDown || shutdown();
  const d = dash.get(nick);
  if (!d) return;
  const live = d.page && !d.page.isClosed() ? d.page : null;
  if (cmd === 'pause' || cmd === 'resume') {
    d.paused = cmd === 'pause';
    remember(nick, d.paused ? 'Dashboard: bot dijeda.' : 'Dashboard: bot dilanjutkan.');
    live?.evaluate((c) => window.__w62Control?.(c), cmd).catch(() => {});
  } else if (cmd === 'restart') {
    remember(nick, 'Dashboard: restart browser.');
    d.restart?.('diminta dashboard');
  } else if (cmd === 'reload') {
    remember(nick, 'Dashboard: muat ulang halaman.');
    live?.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  }
}

function printEvent(idx, nick, ev) {
  record(nick, ev);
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

async function superviseAccount(pw, account, idx, base, headless, botSource, mode) {
  const cfg = accountConfig(base, account, mode);
  const dir = join(PROFILES, safeDir(account));
  const d = { mode: cfg.mode, role: cfg.role, state: 'memulai', paused: false, logs: [], status: null };
  Object.assign(d, { table: null, shot: null, page: null, restart: null });
  dash.set(account, d);
  const tag = (m) => {
    console.log(`${paint(idx, `[${account}]`)} ${m}`);
    remember(account, m);
  };
  const guard = (code) => `if (location.origin === ${JSON.stringify(SITE)}) {\n${code}\n}`;
  let attempt = 0;
  let userClosed = false;

  while (!shuttingDown && !userClosed) {
    let ctx;
    let lastEvent = Date.now();
    let restart;
    const needRestart = new Promise((r) => (restart = r));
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
      await ctx.addInitScript({ content: guard(`window.__W62_CONFIG__ = ${JSON.stringify(cfg)};`) });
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
      let shooting = false;
      const shotTimer = setInterval(async () => {
        if (shooting || Date.now() - dashPolledAt > 10000 || page.isClosed()) return;
        shooting = true;
        d.shot = await page.screenshot({ type: 'jpeg', quality: 50 }).catch(() => d.shot);
        shooting = false;
      }, SHOT_MS);
      const watchdogMs = cfg.timing.watchdogMs;
      const timer = setInterval(() => {
        // Bot dijeda = sengaja diam, bukan macet.
        if (d.paused) lastEvent = Date.now();
        else if (Date.now() - lastEvent > watchdogMs) {
          tag(`Tidak ada event ${Math.round((Date.now() - lastEvent) / 1000)} dtk, memuat ulang ke /.`);
          lastEvent = Date.now();
          page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' }).catch(() => {});
        }
      }, 60000);
      const reason = await needRestart;
      clearInterval(timer);
      clearInterval(shotTimer);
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
    if (shuttingDown || userClosed) break;
    attempt++;
    await sleep(Math.min(60000, 2000 * 2 ** Math.min(attempt, 5)));
  }
  d.state = 'berhenti';
  tag('Berhenti.');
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
  const accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  if (accounts.length < 2 || accounts.length > 8) throw new Error('config.accounts harus berisi 2 sampai 8 nick.');
  if (!raw.hostName || !accounts.includes(raw.hostName)) {
    throw new Error('config.hostName harus salah satu dari accounts.');
  }
  const headless = args.headful ? false : raw.headless !== false;
  const base = normalizeConfig({ ...raw, myName: raw.hostName });
  // runner.config `accounts` = akun yang ikut main (roster). `knownAccounts` (opsional) = akun milikmu lain
  // yang boleh ada di room tanpa menjeda bot.
  const known = Array.isArray(raw.knownAccounts) ? raw.knownAccounts : [];
  const shared = { ...base, accounts: [...accounts, ...known], roster: accounts, hostName: raw.hostName };
  // smartAccounts: akun yang main 'arena' (policy smart) walau mode dasar 'grind' / 'normal'.
  const modes = accountModes(raw, base.mode);
  // Validasi config tiap akun SEBELUM membuka browser: config salah = berhenti dengan kode non-nol.
  const problems = accounts.flatMap((acc) =>
    validateConfig(accountConfig(shared, acc, modes[acc])).map((e) => `[${acc}] ${e}`),
  );
  if (problems.length) {
    throw new Error(`Config tidak valid (${file}):\n  ${problems.join('\n  ')}`);
  }
  const botSource = readFileSync(BOT_JS, 'utf8');
  const pw = await loadPlaywright();

  // Guest dulu, host terakhir (jeda 2 detik).
  const ordered = [...accounts.filter((a) => a !== raw.hostName), raw.hostName];
  console.log(
    `Menjalankan ${ordered.length} akun (${headless ? 'headless' : 'headful'}). Tekan Ctrl+C untuk berhenti.\nRekaman sesi: ${logFile}`,
  );
  for (const acc of accounts) {
    console.log(`  ${paint(accounts.indexOf(acc), acc)}: ${modes[acc]}${acc === raw.hostName ? ', host' : ''}`);
  }
  if (args.dashboard) {
    startDashboard({
      port: args.dashboard === true ? 6262 : Number(args.dashboard),
      getState: dashState,
      getShot: (nick) => dash.get(nick)?.shot ?? null,
      nicks: () => [...dash.keys()],
      onControl: control,
      onPoll: () => (dashPolledAt = Date.now()),
      onClose: onShutdown,
    });
  }
  const tasks = [];
  for (const acc of ordered) {
    if (shuttingDown) break;
    const idx = accounts.indexOf(acc);
    tasks.push(superviseAccount(pw, acc, idx, shared, headless, botSource, modes[acc]));
    await sleep(2000);
  }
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
  node src/runner/cli.js run --config runner.config.json [--headful] [--dashboard [port]]
  node src/runner/cli.js doctor [--config runner.config.json]`;

function shutdown() {
  if (shuttingDown) process.exit(130);
  shuttingDown = true;
  console.log('\nMenutup browser...');
  for (const fn of stopWaiters) fn();
  setTimeout(() => process.exit(0), 8000).unref();
}
process.on('SIGINT', shutdown);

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
