// Membuat screenshot UI extension (popup & options), dashboard runner, terminal runner + banner ke docs/images/.
// Pakai: npm run build && npm run screenshots   (SHOTS=dashboard,terminal untuk sebagian saja)
// Extension dibuka lewat server HTTP lokal dengan stub `chrome.*`; dashboard memakai startDashboard asli dengan
// state palsu. Semua data demo sintetis dengan nick generik.
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startDashboard, summarizeHistory } from '../src/runner/dashboard.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXT = path.join(ROOT, 'dist', 'extension');
const OUT = path.join(ROOT, 'docs', 'images');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

if (!fs.existsSync(path.join(EXT, 'popup', 'popup.html'))) {
  console.error('dist/extension belum ada. Jalankan `npm run build` dulu.');
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });

const ONLY = process.env.SHOTS ? process.env.SHOTS.split(',') : null;
const want = (name) => !ONLY || ONLY.includes(name);
const rp = (n) => n;
const demo = {
  config: {
    enabled: true,
    myName: 'akun.dua',
    role: 'guest',
    mode: 'arena',
    accounts: ['akun.utama', 'akun.dua', 'akun.tiga'],
    hostName: 'akun.utama',
    winnerName: 'akun.tiga',
  },
  status: {
    state: 'acting',
    handler: 'roll',
    round: 9,
    phase: 'pre_roll',
    myCash: rp(6_400_000),
    cash: rp(6_400_000),
    players: ['akun.utama', 'akun.dua', 'akun.tiga'],
    foreign: [],
    insight: {
      round: 9,
      mode: 'arena',
      crisis: false,
      difficulty: 'Normal',
      me: {
        name: 'akun.dua',
        cash: 6_400_000,
        netWorth: 14_800_000,
        loanDebt: 0,
        reserve: 1_800_000,
        exposure: 1_200_000,
        stance: 'agresif',
        stanceWhy: 'kas aman di atas cadangan dan selisih kekayaan kecil terhadap pemimpin',
      },
      opponents: [
        {
          name: 'akun.utama',
          own: true,
          cash: 5_200_000,
          netWorth: 15_600_000,
          loanDebt: 0,
          cities: 7,
          buildings: 5,
          mortgaged: 0,
          provinces: ['Sumatera Utara'],
          nearProvinces: ['Jawa Timur'],
          threat: 2_400_000,
          jailed: false,
          bankrupt: false,
          style: 'agresif',
          trend: 'naik',
          changes: ['beli Surabaya', 'bangun 2 kota'],
        },
        {
          name: 'akun.tiga',
          own: true,
          cash: 2_100_000,
          netWorth: 9_300_000,
          loanDebt: 1_000_000,
          cities: 4,
          buildings: 2,
          mortgaged: 1,
          provinces: [],
          nearProvinces: ['Sulawesi Selatan'],
          threat: 900_000,
          jailed: true,
          bankrupt: false,
          style: 'hati-hati',
          trend: 'turun',
          changes: ['gadai Medan'],
        },
      ],
      leaderName: 'akun.utama',
      notes: ['akun.tiga sedang di Lapas', 'Sulsel tinggal 1 petak untuk dilengkapi'],
      strategy: [
        'Lengkapi provinsi Sulsel sebelum membangun di tempat lain.',
        'Jaga kas minimal sebesar cadangan 1 ronde sewa.',
        'Hindari membeli petak di provinsi milik pemimpin.',
      ],
    },
    decisions: [
      { fn: 'buy', label: 'Beli: beli rp1,1 jt.', reason: 'melengkapi provinsi Sulsel' },
      { fn: 'build', label: 'Bangun 3 kota: Rp1,5 jt.', reason: 'kas di atas cadangan' },
      { fn: 'roll', label: 'Kocok (perfect) dilepas di 86.4% [zona].', reason: 'zona aman dari tol' },
      { fn: 'toll', label: 'Bayar tol: rp300 rb.', reason: 'wajib' },
      { fn: 'skip', label: 'Lewati beli: rp2,4 jt.', reason: 'kas di bawah cadangan' },
      { fn: 'mortgage', label: 'Tidak menggadai.', reason: 'kas masih aman' },
    ].map((d, i) => ({ ...d, ts: Date.now() - (6 - i) * 20000 })),
  },
  logs: [
    'Bot aktif (mode arena, peran tamu).',
    'Mengundang: akun.dua, akun.tiga.',
    'Game dimulai, 3 pemain.',
    'Kocok (perfect) dilepas di 86.4% [zona].',
    'Beli: beli rp1,1 jt.',
    'Bayar tol: rp300 rb.',
    'Kocok (perfect) dilepas di 91.2% [zona].',
    'Bangun 3 kota: Rp1,5 jt.',
    'Kartu Dana Umum: terima rp200 rb.',
    'Lewati beli: rp2,4 jt (kas di bawah cadangan).',
    'Kocok (perfect) dilepas di 88.0% [zona].',
    'Ronde 9 dimulai.',
  ].map((msg, i, a) => ({ type: 'log', level: 'info', msg, ts: Date.now() - (a.length - i) * 15000 })),
};

// ---- Dashboard runner: state palsu (8 akun, game di tengah ronde, satu akun error, satu perlu restart) ----
const NICKS = ['satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan'].map((n) => 'warga.' + n);
const NOW = Date.now();
const DASH_MODES = { 'warga.satu': 'arena' };
/** Nick di game yang berbeda dari label profil (dashboard menampilkan nick + label + id pemain). */
const GAME_NAME = { 'warga.satu': 'SATU.JUARA', 'warga.dua': 'Dua Host' };
const gameName = (n) => GAME_NAME[n] ?? n;
function dashDemo() {
  const T = (s) => new Date(NOW - s * 1000).toLocaleTimeString('id-ID', { hour12: false });
  const feed = [];
  const logs = Object.fromEntries(NICKS.map((n) => [n, []]));
  const add = (s, nick, kind, msg) => {
    const line = `${T(s)} ${kind} ${msg}`;
    feed.push({ ts: NOW - s * 1000, nick, kind, msg: line });
    logs[nick].push(line);
  };
  for (const n of NICKS) add(520, n, 'info', 'Bot aktif.');
  const script = [
    [400, 'warga.satu', 'info', 'Game dimulai, 8 pemain.'],
    [330, 'warga.tiga', 'info', 'Beli: Palembang (Rp1,2 jt).'],
    [300, 'warga.satu', 'info', 'Beli: Makassar (Rp1,6 jt) — melengkapi provinsi Sulsel.'],
    [260, 'warga.lima', 'info', 'Bayar tol: Rp300 rb.'],
    [240, 'warga.enam', 'warn', 'Tombol Kocok tidak muncul 60 dtk; muat ulang halaman.'],
    [200, 'warga.dua', 'info', 'Gadai Bantul (Rp500 rb) untuk bayar sewa.'],
    [180, 'warga.tujuh', 'info', 'Pengaturan disimpan; berlaku setelah restart akun ini.'],
    [150, 'warga.satu', 'info', 'Bangun 3 kota di Sulsel: Rp1,5 jt.'],
    [120, 'warga.empat', 'info', 'Masuk Lapas (Razia).'],
    [95, 'warga.enam', 'error', 'Halaman crash (Target closed); browser dibuka ulang.'],
    [70, 'warga.delapan', 'info', 'Dashboard: bot dijeda.'],
    [45, 'warga.tiga', 'info', 'Kartu Takdir: terima Rp200 rb.'],
    [20, 'warga.satu', 'info', 'Kocok (perfect) dilepas di 88% [zona].'],
    [8, 'warga.lima', 'info', 'Bayar sewa Jakarta Pusat ke warga.satu: Rp640 rb.'],
  ];
  for (const [s, n, k, m] of script) add(s, n, k, m);
  const players = [
    ['warga.satu', 18_400_000, 31_900_000, 12, 33],
    ['warga.tiga', 9_100_000, 22_600_000, 7, 14],
    ['warga.dua', 3_200_000, 17_800_000, 6, 21],
    ['warga.lima', 6_700_000, 15_200_000, 4, 46],
    ['warga.delapan', 7_900_000, 13_400_000, 4, 38],
    ['warga.empat', 2_100_000, 9_700_000, 4, 12],
    ['warga.tujuh', 4_800_000, 8_900_000, 3, 27],
    ['warga.enam', 1_300_000, 6_100_000, 1, 5],
  ].map(([label, cash, netWorth, tiles, position], i) => ({
    id: 'p' + (i + 1),
    name: gameName(label),
    cash,
    netWorth,
    debt: label === 'warga.dua' ? 1_500_000 : 0,
    receivables: label === 'warga.satu' ? 1_500_000 : 0,
    position,
    inJail: label === 'warga.empat',
    skipTurns: 0,
    bankrupt: false,
    afk: label === 'warga.tujuh',
    auto: label === 'warga.lima',
    connected: label !== 'warga.enam',
    keepCards: label === 'warga.tiga' ? ['Bebas Razia'] : [],
    tiles,
    assetValue: netWorth - cash,
    provinces: label === 'warga.satu' ? ['sulsel', 'dki'] : [],
    salary: 1_000_000,
  }));
  const own = (ids, owner, lv = 0, m = false) => ids.map((i) => [i, owner, lv, m]);
  const tiles = [
    ...own([29, 30, 31], 'p1', 3),
    ...own([45, 46, 47], 'p1', 2),
    ...own([37, 38, 39], 'p1', 1),
    ...own([13, 14, 15], 'p2', 1),
    ...own([1, 2, 3, 6], 'p2'),
    ...own([25, 26], 'p3', 0, true),
    ...own([27, 41, 42, 43], 'p3'),
    ...own([18, 19, 21, 22], 'p4'),
    ...own([9, 10, 11, 17], 'p5'),
    ...own([5, 7, 33, 34], 'p6'),
    ...own([49, 50], 'p7'),
    ...own([51], 'p7', 0, true),
    ...own([23], 'p8'),
  ].filter(([i]) => i < 48);
  const table = {
    round: 14,
    maxRounds: 20,
    roundsLeft: 6,
    gameMode: 'ronde',
    difficulty: 'medium',
    crisis: false,
    rentMultiplier: 1.2,
    feeMultiplier: 1,
    tempo: 'normal',
    phase: 'pre_roll',
    currentPlayer: 'p1',
    turnOrder: players.map((p) => p.id),
    dice: [4, 3],
    treasury: 12_600_000,
    pending: null,
    players,
    tiles,
    loans: [{ borrower: 'p3', lender: 'p1', owed: 1_500_000, turnsLeft: 3, kind: 'player' }],
    fees: { toll: 300_000, parking: 200_000, raidFine: 500_000, courtFine: 400_000, courtWin: 400_000, bail: 500_000 },
    salaryThisTurn: 1_000_000,
    room: { map: 'pulau', awards: true, startingCash: 10_000_000, maxPlayers: 8, visibility: 'private' },
    foreign: [],
    events: [
      'Ronde 13 dimulai.',
      'Dua Host meminjam dari SATU.JUARA (Rp1,5 jt).',
      'warga.empat masuk Lapas.',
      'warga.tujuh AFK.',
      'warga.lima menyalakan Auto.',
      'SATU.JUARA membangun Makassar jadi Perumahan Elit.',
      'Ronde 14 dimulai.',
      'SATU.JUARA lewat START (+Rp1 jt).',
      'warga.tiga membeli Palembang.',
      'warga.enam terputus.',
    ],
  };
  const accounts = NICKS.map((nick, i) => {
    const arena = DASH_MODES[nick] === 'arena';
    const broken = nick === 'warga.enam';
    return {
      nick,
      name: gameName(nick),
      mode: arena ? 'arena' : 'grind',
      role: nick === 'warga.dua' ? 'host' : 'guest',
      state: broken ? 'restart' : 'online',
      paused: nick === 'warga.delapan',
      stale: nick === 'warga.tujuh',
      path: '/room/K7Q2',
      logs: logs[nick],
      hasShot: !broken,
      status: broken
        ? null
        : {
            state: i % 3 ? 'waiting' : 'acting',
            handler: i % 3 ? null : 'roll',
            decisions: arena
              ? [{ label: 'Bangun 3 kota: Rp1,5 jt', reason: 'kas di atas cadangan, provinsi lengkap' }]
              : [{ label: 'Lewati beli', reason: 'mode grind: biarkan pemenang unggul' }],
            insight: arena
              ? {
                  round: 14,
                  mode: 'arena',
                  me: {
                    name: gameName(nick),
                    stance: 'agresif',
                    stanceWhy: 'memimpin Rp9,3 jt, kas di atas cadangan',
                    reserve: 2_400_000,
                    cash: 18_400_000,
                    netWorth: 31_900_000,
                  },
                  notes: ['Sisa 6 ronde.', 'warga.empat sedang di Lapas.'],
                  strategy: [
                    'Lengkapi provinsi sebelum membangun di tempat lain.',
                    'Jaga kas minimal sebesar cadangan 1 ronde sewa.',
                  ],
                }
              : null,
            lastAction: { msg: arena ? 'Kocok (perfect) dilepas di 88%' : 'Menunggu giliran' },
          },
    };
  });
  const raw = {
    headless: true,
    accounts: NICKS,
    hostName: 'warga.dua',
    winnerName: 'warga.satu',
    mode: 'grind',
    smartAccounts: ['warga.satu'],
    accountModes: Object.fromEntries(NICKS.map((n) => [n, DASH_MODES[n] || 'grind'])),
    room: {
      access: 'privat',
      mode: 'ronde',
      rounds: 20,
      difficulty: 'normal',
      startingCash: 10,
      maxPlayers: 8,
      tempo: 'normal',
      map: 'acak',
      awards: true,
      autoByAchievement: false,
    },
    timing: { minStartPlayers: 8 },
    nicks: Object.fromEntries(NICKS.map((n) => [n, gameName(n)])),
  };
  const state = {
    now: NOW,
    startedAt: NOW - (3 * 3600 + 42 * 60) * 1000,
    idle: false,
    roster: NICKS,
    stopPending: false,
    applyPending: false,
    accounts,
    table: { ts: NOW - 2000, data: table },
    feed,
  };
  // Riwayat sintetis: 3 hari, satu game tiap ±25 menit, pemenang bergiliran (deterministik).
  const rows = [];
  for (let g = 0; g < 36; g++) {
    const ts = NOW - (36 - g) * 25 * 60 * 1000 - Math.floor(g / 12) * 10 * 3600 * 1000;
    const order = NICKS.map((n, i) => [n, (i * 7 + g * 3) % 8]).sort((a, b) => a[1] - b[1]);
    const ranking = order.map(([n]) => 'id-' + n);
    const standings = order.map(([n], i) => ({ id: 'id-' + n, name: n, netWorth: 30_000_000 - i * 3_000_000 }));
    for (const n of NICKS) rows.push({ nick: n, ts, type: 'game_over', round: 20, ranking, standings });
  }
  NICKS.forEach((n, i) => {
    rows.push({ nick: n, ts: NOW - 3 * 24 * 3600 * 1000, type: 'level', level: 28 + i });
    rows.push({ nick: n, ts: NOW - 3600 * 1000, type: 'level', level: 30 + i });
  });
  rows.sort((a, b) => a.ts - b.ts);
  const history = { ...summarizeHistory(rows, NOW), loading: false };
  return { state, raw, history };
}

/** Terminal `npm run runner -- run --dashboard` (contoh sintetis), dirender sebagai HTML. */
function terminalHtml() {
  const C = ['#4ec9e0', '#e5c07b', '#c678dd', '#98c379', '#61afef', '#e06c75', '#56d4dd', '#f0d58c'];
  const tag = (n) => `<span style="color:${C[NICKS.indexOf(n)]}">[${n}]</span>`;
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const lines = [
    '<span class="p">$</span> npm run runner -- run --dashboard',
    '',
    'Menjalankan 8 akun (headless). Tekan Ctrl+C untuk berhenti.',
    'Rekaman sesi: .runner-logs/sesi-2026-11-29T09-12-04-511Z.jsonl',
    ...NICKS.map(
      (n, i) =>
        `  <span style="color:${C[i]}">${n}</span>: ${DASH_MODES[n] || 'grind'}${n === 'warga.dua' ? ', host' : ''}`,
    ),
    'Dashboard: http://127.0.0.1:6262',
    ...[
      ['warga.satu', '09:12:09', 'info', 'Bot aktif (mode arena, peran tamu).'],
      ['warga.dua', '09:12:11', 'info', 'Membuat room privat (Ronde 20, Normal, 8 pemain).'],
      ['warga.dua', '09:12:14', 'info', 'Mengundang: warga.satu, warga.tiga, warga.empat, …'],
      ['warga.tiga', '09:12:17', 'info', 'Menerima undangan dari warga.dua.'],
      ['warga.dua', '09:12:41', 'info', 'Semua akun hadir (8/8). Mulai game.'],
      ['warga.satu', '09:13:02', 'info', 'Kocok (perfect) dilepas di 86% [zona].'],
      ['warga.satu', '09:13:06', 'info', 'Beli: Makassar (Rp1,6 jt) — melengkapi provinsi Sulsel.'],
      ['warga.lima', '09:13:20', 'info', 'Bayar tol: Rp300 rb.'],
      ['warga.enam', '09:13:48', 'warn', 'Tombol Kocok tidak muncul 60 dtk; muat ulang halaman.'],
      ['warga.dua', '09:14:03', 'info', 'Gadai Bantul (Rp500 rb) untuk bayar sewa.'],
      ['warga.enam', '09:14:31', 'error', 'Halaman crash (Target closed); browser dibuka ulang.'],
      ['warga.satu', '09:14:55', 'info', 'Bangun 3 kota di Sulsel: Rp1,5 jt.'],
    ].map(([n, t, k, m]) => {
      const kind = k === 'error' ? '<span class="e">error</span>' : k === 'warn' ? '<span class="w">warn</span>' : k;
      return `${tag(n)} ${t} ${kind} ${esc(m)}`;
    }),
    '<span class="p">^C</span>',
    'Akan berhenti setelah game ini selesai. Ctrl+C lagi = paksa berhenti sekarang.',
  ];
  return (
    `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#e9ecf1;padding:24px;font:14px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace}
    .win{width:1000px;border-radius:12px;overflow:hidden;background:#141821;color:#d4d8e0;
      box-shadow:0 2px 4px rgb(0 0 0/.12),0 18px 40px rgb(0 0 0/.18)}
    .bar{display:flex;gap:8px;align-items:center;padding:11px 14px;background:#20252f;color:#8a93a3;font-size:12px}
    .bar i{width:12px;height:12px;border-radius:50%;background:#ff5f57}.bar i+i{background:#febc2e}
    .bar i+i+i{background:#28c840}.bar span{margin-left:10px}pre{margin:0;padding:16px 18px 20px;white-space:pre-wrap}
    .p{color:#7f8796}.e{color:#ff6b6b;font-weight:700}.w{color:#e5c07b}
  </style><div class="win"><div class="bar"><i></i><i></i><i></i><span>warga62-autoplay — contoh sintetis</span></div>` +
    `<pre>${lines.join('\n')}</pre></div>`
  );
}

// Dipasang sebelum skrip halaman: stub minimal chrome.* berbasis memori.
function installStub(data) {
  const mk = () => {
    const store = {};
    return {
      async get(keys) {
        const ks = keys == null ? Object.keys(store) : Array.isArray(keys) ? keys : [keys];
        const r = {};
        for (const k of ks) if (k in store) r[k] = structuredClone(store[k]);
        return r;
      },
      async set(obj) {
        Object.assign(store, structuredClone(obj));
      },
      setAccessLevel: async () => {},
      onChanged: { addListener() {} },
      _store: store,
    };
  };
  const local = mk();
  const session = mk();
  local._store['w62.config'] = data.config;
  local._store['w62.logs'] = data.logs;
  Object.defineProperty(session._store, 'w62.status', {
    enumerable: true,
    get: () => ({ ...data.status, receivedAt: Date.now() - 2000 }),
  });
  window.chrome = {
    storage: { local, session, onChanged: { addListener() {} } },
    runtime: {
      getURL: (p) => '/' + p,
      openOptionsPage() {},
      sendMessage: async () => ({}),
      onMessage: { addListener() {} },
    },
    tabs: { create() {} },
  };
}

const server = http.createServer((req, res) => {
  const p = path.join(EXT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(EXT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const out = (n) => path.join(OUT, n);

const GUTTER = 24;
const BASE_CSS = '[hidden]{display:none!important}';

/** Screenshot dipotong ke konten (bounding box elemen) + gutter rata. */
async function shoot(page, file, selectors, { fullWidth = false } = {}) {
  await page.addStyleTag({ content: BASE_CSS + '.savebar{display:none!important}body{padding-bottom:64px!important}' });
  const box = await page.evaluate(
    ({ selectors, fullWidth }) => {
      let x1 = Infinity;
      let y1 = Infinity;
      let x2 = 0;
      let y2 = 0;
      for (const sel of selectors) {
        for (const el of document.querySelectorAll(sel)) {
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          const sh = el.matches('main, .tabs, .toggle') || el.closest('main, .toggle') === el ? 8 : 0;
          x1 = Math.min(x1, r.left + window.scrollX);
          y1 = Math.min(y1, r.top + window.scrollY);
          x2 = Math.max(x2, r.right + window.scrollX + sh);
          y2 = Math.max(y2, r.bottom + window.scrollY + sh);
        }
      }
      return { x1, y1, x2, y2, w: document.documentElement.clientWidth, fullWidth };
    },
    { selectors, fullWidth },
  );
  const x = box.fullWidth ? 0 : Math.max(0, box.x1 - GUTTER);
  const right = box.fullWidth ? box.w : box.x2 + GUTTER;
  await page.screenshot({
    path: out(file),
    fullPage: true,
    clip: {
      x,
      y: Math.max(0, box.y1 - GUTTER),
      width: right - x,
      height: box.y2 + GUTTER - Math.max(0, box.y1 - GUTTER),
    },
  });
}

async function newPage(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.warn('pageerror:', e.message));
  await page.addInitScript(installStub, demo);
  return page;
}

try {
  if (want('dashboard')) {
    const { state, raw, history } = dashDemo();
    // Screenshot game palsu per akun (JPEG sintetis, bukan layar game asli).
    const sp = await newPage(640, 450);
    const shots = {};
    for (const [i, n] of NICKS.entries()) {
      await sp.setContent(
        `<body style="margin:0;height:450px;display:grid;place-items:center;font:600 22px system-ui;color:#fff;` +
          `background:linear-gradient(160deg,hsl(${150 + i * 9} 45% 30%),hsl(${200 + i * 9} 50% 16%))">` +
          `<div style="text-align:center">Layar game ${n}<div style="font-size:14px;opacity:.7">contoh</div></div>`,
      );
      shots[n] = await sp.screenshot({ type: 'jpeg', quality: 70 });
    }
    await sp.context().close();
    let cfg = raw;
    const dash = startDashboard({
      port: 0,
      getState: () => ({ ...state, now: Date.now(), table: { ...state.table, ts: Date.now() - 2000 } }),
      getShot: (n) => shots[n] ?? null,
      nicks: () => NICKS,
      onControl: () => {},
      getConfig: () => cfg,
      saveConfig: (patch) => ((cfg = { ...cfg, ...patch }), { errors: [] }),
      getHistory: () => history,
    });
    await new Promise((r) => (dash.server.listening ? r() : dash.server.once('listening', r)));
    const url = `http://127.0.0.1:${dash.server.address().port}/`;
    // README memakai tema terang; SHOTS_DARK=1 juga membuat versi gelap untuk pengecekan.
    for (const scheme of process.env.SHOTS_DARK ? ['light', 'dark'] : ['light']) {
      const sfx = scheme === 'dark' ? '-dark' : '';
      for (const [w, h, name] of [
        [1440, 900, 'dashboard'],
        [390, 844, 'dashboard-mobile'],
      ]) {
        const ctx = await browser.newContext({
          viewport: { width: w, height: h },
          deviceScaleFactor: w > 800 ? 1.5 : 2,
          colorScheme: scheme,
        });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => console.warn('pageerror:', e.message));
        await page.goto(url);
        await page.waitForTimeout(900);
        await page.screenshot({ path: out(`${name}${sfx}.png`), fullPage: name === 'dashboard' });
        if (name === 'dashboard') {
          // Meja: peluang juara, AFK/Auto/putus, id pemain, kejadian dari selisih snapshot.
          await page.goto(url + '#meja');
          await page.waitForTimeout(900);
          await page.screenshot({ path: out(`dashboard-meja${sfx}.png`), fullPage: true });
          await page.goto(url + '#pengaturan');
          await page.waitForTimeout(900);
          // Bar Simpan sticky: perbesar viewport ke tinggi halaman supaya bar ada di bawah, bukan di tengah.
          const full = await page.evaluate(() => document.documentElement.scrollHeight);
          await page.setViewportSize({ width: w, height: full });
          await page.screenshot({ path: out(`dashboard-pengaturan${sfx}.png`) });
          // Preset "1 bot jadi tamu": 1 jendela bot, host dimainkan manual.
          await page.setViewportSize({ width: w, height: h });
          await page.getByRole('button', { name: '1 bot jadi tamu' }).click();
          await page.waitForTimeout(300);
          await page
            .locator('form')
            .first()
            .screenshot({ path: out(`dashboard-preset${sfx}.png`) });
        }
        await ctx.close();
      }
    }
    dash.server.close();
  }

  if (want('terminal')) {
    const tp = await newPage(1048, 900);
    await tp.setContent(terminalHtml());
    const box = await tp.locator('.win').boundingBox();
    await tp.screenshot({
      path: out('runner-terminal.png'),
      clip: { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 },
    });
    await tp.context().close();
  }

  if (want('extension')) {
    // Popup
    const pop = await newPage(408, 600);
    await pop.goto(`${base}/popup/popup.html`);
    await pop.addStyleTag({
      content:
        'body{width:360px!important;padding:24px!important}.logs{height:auto!important;overflow:visible!important}',
    });
    await pop.waitForTimeout(600);
    await shoot(pop, 'popup.png', ['body > *'], { fullWidth: true });
    await pop.context().close();

    // Options (desktop)
    const opt = await newPage(1280, 800);
    await opt.goto(`${base}/options/options.html`);
    for (const tab of ['akun', 'mode', 'room', 'capaian', 'strategi', 'monitor', 'log']) {
      await opt.click(`[data-tab="${tab}"]`);
      await opt.waitForTimeout(300);
      if (tab === 'capaian') {
        // Daftar pencapaian punya scroll internal; potong tepat setelah 4 baris kartu supaya tidak ada kartu terpotong.
        await opt.evaluate(() => {
          const list = document.querySelector(
            '#tab-capaian [style*="overflow"], #tab-capaian .catalog, #tab-capaian ul',
          );
          const box =
            list ??
            [...document.querySelectorAll('#tab-capaian *')].find((e) => getComputedStyle(e).overflowY === 'auto');
          if (!box) return;
          const items = [...box.children];
          const top = box.getBoundingClientRect().top;
          const cut = items[7] ?? items[items.length - 1];
          if (cut) box.style.maxHeight = `${Math.ceil(cut.getBoundingClientRect().bottom - top)}px`;
          box.style.overflow = 'hidden';
        });
      }
      await shoot(opt, `options-${tab}.png`, ['.masthead', '.notice', '.layout', 'main']);
    }
    await opt.context().close();

    // Monitor (mobile)
    const mob = await newPage(390, 844);
    await mob.goto(`${base}/options/options.html`);
    await mob.addStyleTag({ content: 'body{padding-left:24px!important;padding-right:32px!important}' });
    await mob.click('[data-tab="monitor"]');
    await mob.waitForTimeout(300);
    await shoot(mob, 'options-monitor-mobile.png', ['.masthead', '.notice', '.layout', 'main'], { fullWidth: true });
    await mob.context().close();
  }

  // Banner
  if (want('banner')) {
    const svg = fs.readFileSync(out('banner.svg'), 'utf8');
    const bp = await newPage(1280, 400);
    await bp.setContent(`<body style="margin:0">${svg}</body>`);
    await bp.screenshot({ path: out('banner.png'), clip: { x: 0, y: 0, width: 1280, height: 400 } });
    await bp.context().close();
  }
} finally {
  await browser.close();
  server.close();
}
// Kompres PNG kalau pngquant terpasang (opsional, bukan dependency).
const pngs = fs.readdirSync(OUT).filter((f) => f.endsWith('.png') && f !== 'banner.png');
const q = spawnSync('pngquant', ['--quality', '80-95', '--skip-if-larger', '--force', '--ext', '.png', ...pngs], {
  cwd: OUT,
});
if (q.error) console.log('pngquant tidak ada; PNG tidak dikompres.');
console.log('Selesai: docs/images/');
