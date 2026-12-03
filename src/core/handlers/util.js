/**
 * Helper bersama untuk handler. Fungsi murni (tanpa DOM) diekspor agar bisa diuji.
 */
import { PROVINCES, TILES } from '../data/board.js';
import { KEEP_CARDS } from '../data/cards.js';
import { norm } from '../dom/query.js';
import { playersOf } from '../state/reader.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Game menempelkan nama provinsi tanpa spasi di tombol/label kota ("banda acehaceh · tanah kavling"), jadi
// nama provinsi tepat setelah nama kota juga dianggap batas kata.
const TILE_PATTERNS = TILES.map((t, i) => ({
  i,
  kind: t.kind,
  name: norm(t.name),
  prov: t.province ? norm(PROVINCES[t.province]?.name ?? '') : '',
}))
  .map((e) => ({
    ...e,
    re: new RegExp(`(^|[^a-z0-9])${esc(e.name)}($|[^a-z0-9]${e.prov ? `|${esc(e.prov)}` : ''})`),
  }))
  .sort((a, b) => b.name.length - a.name.length);

/**
 * Cari indeks petak dari teks (nama kota / gerbang). `kinds` membatasi jenis petak.
 * @param {string} text
 * @param {string[]} [kinds]
 * @returns {number|null}
 */
export function tileIndexFromText(text, kinds = ['city']) {
  const t = norm(text);
  if (!t) return null;
  for (const e of TILE_PATTERNS) if (kinds.includes(e.kind) && e.re.test(t)) return e.i;
  return null;
}

/** Nama petak dari data papan ("Makassar"), atau null bila indeks tidak dikenal. */
export function tileName(tile) {
  return Number.isInteger(tile) ? (TILES[tile]?.name ?? null) : null;
}

const KEEP_ALIASES = {
  'restu-ibu': ['restu ibu'],
  'orang-dalam': ['orang dalam'],
  'joki-dadu': ['joki'],
  'voucher-tol': ['voucher tol', 'voucher'],
  'flash-sale': ['flash sale'],
  'numpang-dulu': ['numpang'],
  pengacara: ['pengacara'],
  asuransi: ['asuransi'],
  'juru-parkir': ['juru parkir'],
  'surat-rt': ['surat keterangan rt', 'surat rt', 'keterangan rt'],
};

/** Id kartu simpanan dari teks tombol ("Pakai Pengacara Kenalan" -> 'pengacara'), atau null. */
export function keepCardIdFromText(text) {
  const t = norm(text);
  for (const [id, card] of Object.entries(KEEP_CARDS)) {
    if (t.includes(norm(card.name))) return id;
  }
  for (const [id, words] of Object.entries(KEEP_ALIASES)) {
    if (words.some((w) => t.includes(w))) return id;
  }
  return null;
}

/** "3 petak ke depan" -> 3, selain itu null. */
export function tollStepsFromText(text) {
  const m = /(\d+)\s*petak ke depan/.exec(norm(text));
  return m ? Number(m[1]) : null;
}

/** "terima 25%" / "25%" -> 25. */
export function percentFromText(text) {
  const m = /(\d+)\s*%/.exec(String(text ?? ''));
  return m ? Number(m[1]) : null;
}

/** Nama pengirim dari judul "<nama> mengajak mabar" / "<nama> minta uang". */
export function nameFromTitle(text, suffix) {
  const re = suffix === 'mabar' ? /^(.+?)\s+mengajak mabar$/i : /^([^/]+?)\s+minta uang\b/i;
  const m = re.exec(
    String(text ?? '')
      .replace(/\s+/g, ' ')
      .trim(),
  );
  return m ? m[1].trim() : null;
}

/** Akses yang dikenal (privat/teman/publik); selain itu dipaksa privat. */
export const safeAccess = (a) => (a === 'teman' || a === 'publik' ? a : 'privat');

/** Label tombol opsi segmented ruang tunggu dari cfg.room. Akses tak dikenal dipaksa ke Privat. */
export function roomOptionLabels(room = {}) {
  const access = { privat: 'Privat', teman: 'Teman', publik: 'Publik' }[safeAccess(room.access)];
  const cash = { 5: 'Rp5 jt', 10: 'Rp10 jt', 15: 'Rp15 jt' }[room.startingCash];
  const players = { 4: '4 orang', 6: '6 orang', 8: '8 orang' }[room.maxPlayers];
  const map = {
    pulau: 'Pulau',
    'kota-banjir': 'Kota Banjir',
    'ibu-kota-baru': 'Ibu Kota Baru',
    'desa-sawah': 'Desa Sawah',
    acak: 'Acak',
  }[room.map];
  const diff = { santai: 'Santai', normal: 'Normal', inflasi: 'Inflasi', krismon: 'Krismon' }[room.difficulty];
  const mode = { survival: 'Survival', ronde: 'Ronde' }[room.mode];
  const tempo = { santai: 'Santai', normal: 'Normal', kilat: 'Kilat' }[room.tempo];
  // Sub-opsi jumlah ronde ("Batas ronde") hanya muncul saat mode Ronde dipilih.
  // Label asli di game: "10 ronde" / "15 ronde" / "20 ronde".
  const rounds = room.mode === 'ronde' ? { 10: '10 ronde', 15: '15 ronde', 20: '20 ronde' }[room.rounds] : null;
  return [
    { key: 'access', label: access },
    { key: 'tempo', label: tempo, legend: 'Tempo' },
    { key: 'mode', label: mode },
    { key: 'rounds', label: rounds },
    { key: 'difficulty', label: diff, legend: 'Tingkat kesulitan' },
    { key: 'startingCash', label: cash },
    { key: 'maxPlayers', label: players },
    { key: 'map', label: map },
    { key: 'awards', label: room.awards === false ? 'Lewati' : 'Ada' },
  ].filter((x) => x.label);
}

export const IGNORED_LABELS = new Set(['tutup', 'chat', 'aset', 'riwayat', 'menu', 'stiker', 'nanti']);

/** Nama pemain yang bukan akun milik user (tanpa beda huruf besar/kecil). */
export function foreignPlayers(players, accounts) {
  const own = new Set((accounts ?? []).map((n) => String(n).trim().toLowerCase()));
  return players.filter((n) => !own.has(String(n).trim().toLowerCase()));
}

export function nowMs(ctx) {
  const n = ctx?.now;
  return typeof n === 'function' ? n() : typeof n === 'number' ? n : Date.now();
}

/** true bila aksi `key` boleh jalan (tidak dalam jeda `ms`); mencatat waktunya di ctx.memo. */
export function throttle(ctx, key, ms) {
  const t = (ctx.memo.__throttle ??= {});
  const now = nowMs(ctx);
  if (now - (t[key] ?? 0) < ms) return false;
  t[key] = now;
  return true;
}

export const pause = (ctx) => ctx.act.pause(ctx.cfg?.timing?.actionDelayMs);

/**
 * Tutup dialog: klik "Tutup" di dalam `box` (opsional juga di seluruh halaman), lalu Escape bila
 * `isOpen()` masih benar. Tanpa `isOpen` dianggap tertutup setelah mencoba.
 * @param {object} ctx
 * @param {{box?: Element|null, isOpen?: () => any, anywhere?: boolean, enabledOnly?: boolean, waitMs?: number, escMs?: number}} [opts]
 * @returns {Promise<boolean>} true bila dialog tidak lagi terbuka.
 */
export async function closeDialog(ctx, opts = {}) {
  const { box = null, anywhere = true, enabledOnly = true, waitMs = 1000, escMs = 800 } = opts;
  const open = typeof opts.isOpen === 'function' ? opts.isOpen : () => false;
  const { findButton } = ctx.dom;
  const close =
    (box || anywhere ? findButton('tutup', box ?? document, { enabledOnly }) : null) ||
    (anywhere && box ? findButton('tutup', document, { enabledOnly }) : null);
  if (close) {
    ctx.act.click(close);
    if (await ctx.act.waitFor(() => !open(), { timeout: waitMs })) return true;
  }
  const target = typeof document !== 'undefined' ? (document.activeElement ?? document.body) : null;
  if (target) ctx.act.pressKey(target, 'keydown', 'Escape');
  return !!(await ctx.act.waitFor(() => !open(), { timeout: escMs }));
}

/** Panggil fungsi policy(view, ...args); undefined/gagal -> fallback (nilai atau fungsi). */
export function ask(ctx, fnName, fallback, ...args) {
  try {
    const fn = ctx.policy?.[fnName];
    if (typeof fn === 'function' && ctx.view) {
      const r = fn.call(ctx.policy, ctx.view, ...args);
      if (r !== undefined) return r;
    }
  } catch (e) {
    ctx.log.warn(`Strategi ${fnName} gagal: ${e?.message ?? e}`);
  }
  return typeof fallback === 'function' ? fallback() : fallback;
}

const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/** Giliran saya? Bila state tidak terbaca dianggap ya (DOM yang menentukan). */
export function isMyTurnOrUnknown(ctx) {
  const cp = ctx.game?.currentPlayer;
  if (cp == null || !ctx.me) return true;
  return sameId(cp, ctx.me.id);
}

export function findPlayerByName(game, name) {
  const n = norm(name);
  return playersOf(game).find((p) => norm(p.name) === n) ?? null;
}

export function findPlayerById(game, id) {
  return playersOf(game).find((p) => sameId(p.id, id)) ?? null;
}

/** Pemain yang namanya muncul di teks (nama terpanjang dulu). */
export function findPlayerInText(game, text) {
  const t = norm(text);
  return (
    playersOf(game)
      .filter((p) => p.name && t.includes(norm(p.name)))
      .sort((a, b) => String(b.name).length - String(a.name).length)[0] ?? null
  );
}

/** Petak tempat saya berdiri (dari state), atau null. */
export const myPosition = (ctx) => (Number.isFinite(ctx.me?.position) ? ctx.me.position : null);

/** Kontainer baris terbesar yang hanya memuat satu tombol sejenis (untuk membaca nama kota di samping tombol). */
export function rowOfButton(ctx, btn, sameKind) {
  let row = btn;
  for (let p = btn.parentElement, i = 0; p && i < 6; p = p.parentElement, i++) {
    const n = ctx.dom.buttons(p).filter((b) => sameKind(ctx.dom.labelOf(b))).length;
    if (n !== 1) break;
    row = p;
  }
  return row;
}

/**
 * Akun lain (selain saya) yang ikut main sesi ini: cfg.roster (fallback cfg.accounts untuk config lama).
 * Hanya roster yang diundang/ditunggu host; cfg.accounts (akun dikenal) hanya whitelist pengaman.
 */
export function otherAccounts(cfg) {
  const me = norm(cfg.myName);
  const list = Array.isArray(cfg.roster) ? cfg.roster : (cfg.accounts ?? []);
  return list.filter((n) => norm(n) !== me);
}

/** Maks. pemain room yang diterapkan host (roomPreset dari planner menimpa cfg.room). */
export function roomMaxPlayers(cfg) {
  const n = cfg?.roomPreset?.maxPlayers ?? cfg?.room?.maxPlayers;
  return Number.isFinite(n) && n >= 2 ? n : 4;
}

/**
 * Pilih akun yang boleh diundang sekarang (murni). Hanya akun roster yang belum hadir dan belum
 * berstatus "Terundang"; total tamu (hadir + menunggu + undangan baru) tidak pernah melebihi maxPlayers − 1.
 * @param {{missing: string[], pending?: string[], count?: number, maxPlayers: number}} p
 *   missing = akun roster yang belum hadir, pending = yang sudah "Terundang", count = pemain di room (termasuk saya)
 * @returns {{invite: string[], skipped: string[]}}
 */
export function selectInvitees({ missing = [], pending = [], count = 1, maxPlayers = 4 }) {
  const isPending = (n) => pending.some((p) => norm(p) === norm(n));
  const waiting = missing.filter(isPending).length;
  const guestsNow = Math.max(0, (Number.isFinite(count) ? count : 1) - 1);
  const free = Math.max(0, maxPlayers - 1 - guestsNow - waiting);
  const fresh = missing.filter((n) => !isPending(n));
  return { invite: fresh.slice(0, free), skipped: fresh.slice(free) };
}

const NAME_CHAR = '[\\p{L}\\p{N}\\p{M}._-]';

/**
 * Apakah `name` muncul utuh (bukan potongan nick lain) di `text`. Tanpa beda huruf besar/kecil.
 * Titik penutup kalimat setelah nama ("… JULE.") tetap dianggap batas.
 */
export function textHasName(text, name) {
  const n = norm(name);
  if (!n) return false;
  return new RegExp(`(?<!${NAME_CHAR})${esc(n)}(?=\\.?(?!${NAME_CHAR}))`, 'u').test(norm(text));
}

/**
 * Nama dari `wanted` yang ada di sebuah elemen. textContent menggabungkan teks anak TANPA spasi
 * ("JULE" + "Rp5 jt" → "julerp5 jt"), jadi cek tiap text node dulu (nama utuh), lalu teks gabungan
 * (nama utuh), lalu fallback `includes` (perilaku lama). Nama terpanjang dulu.
 */
export function nameInElement(el, wanted) {
  if (!el) return null;
  const names = [...wanted].sort((a, b) => norm(b).length - norm(a).length);
  const parts = [];
  if (typeof document !== 'undefined' && el.nodeType === 1) {
    const walker = document.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue.trim()) parts.push(n.nodeValue);
  }
  return nameInParts(parts, el.textContent ?? '', names);
}

/** Bagian murni dari nameInElement (bisa diuji tanpa DOM). */
export function nameInParts(parts, joined, names) {
  return (
    names.find((n) => parts.some((t) => textHasName(t, n))) ??
    names.find((n) => textHasName(joined, n)) ??
    names.find((n) => norm(n) && norm(joined).includes(norm(n))) ??
    null
  );
}

/** Nama akun (dari `wanted`) yang muncul utuh di `text`; nama terpanjang dulu agar "JULE" tak kalah oleh "JUL". */
export function nameInText(text, wanted) {
  return [...wanted].sort((a, b) => norm(b).length - norm(a).length).find((n) => textHasName(text, n)) ?? null;
}

/** Teks notifikasi/peristiwa ("JULE bergabung", "JULE keluar") bukan bukti kehadiran. */
const EVENT_TEXT =
  /(^|\s)(bergabung|keluar|masuk|meninggalkan|diundang|terundang|mengajak|undang|dikeluarkan)(\s|$|[.!])/u;

/**
 * Gabungkan bukti kehadiran di ruang tunggu (murni, bisa diuji).
 * - `texts`: teks pendek dari elemen ruang tunggu (sudah tanpa modal Undang teman / dialog / chat).
 * - `players`: nama dari `game.players` (React state) bila terbaca; sumber paling andal.
 * - `onlyHost`: teks "Butuh minimal 2 pemain." terlihat → pasti belum ada akun lain.
 * - `startEnabled`: "Mulai main" aktif → game sendiri menjamin ≥ 2 pemain.
 * @returns {{present: string[], missing: string[], count: number}}
 */
export function combinePresence({ others, texts, players = [], onlyHost = false, startEnabled = false }) {
  const roster = texts.filter((t) => !EVENT_TEXT.test(norm(t)));
  const inGame = new Set(players.map(norm).filter(Boolean));
  const present = onlyHost ? [] : others.filter((n) => inGame.has(norm(n)) || roster.some((t) => textHasName(t, n)));
  const missing = others.filter((n) => !present.includes(n));
  const count = Math.min(1 + others.length, Math.max(1 + present.length, startEnabled && !onlyHost ? 2 : 1));
  return { present, missing, count };
}

const NOT_LOBBY = '[role="dialog"], [aria-modal="true"], dialog, [data-w62]';
const LOBBY_CONTROL = /^(mulai main|undang teman|bagikan link|link tersalin|atur)$/;
const CHAT_CLIMB_MAX = 4;

const INVITE_SUBTITLE = /^teman yang online dan tidak sedang main\.?$/;
const CLICKABLE = 'button, a[href], [role="button"]';
const DIALOG = '[role="dialog"], [aria-modal="true"], dialog';

/**
 * Kontainer modal "Undang teman", atau null bila modal tertutup.
 * Lobby punya TOMBOL "Undang teman" dan tombol "Tutup" lain (panel Aturan main), jadi:
 * - jangkar = subjudul "Teman yang online dan tidak sedang main." atau judul "Undang teman" yang BUKAN tombol;
 * - naik ke leluhur terdekat yang punya tombol "Tutup", tapi ditolak bila sudah memuat kontrol lobby
 *   ("Bagikan link", "Mulai main", tombol "Undang teman", "Atur") atau sampai BODY/HTML.
 */
export function inviteModalBox(dom) {
  const hasClose = (p) => !!dom.findButton('tutup', p, { enabledOnly: false });
  const anchors = [dom.findLeaf(INVITE_SUBTITLE), dom.findLeaf('undang teman')];
  for (const a of anchors) {
    if (!a || a.closest?.(CLICKABLE)) continue;
    const dialog = a.closest?.(DIALOG);
    const box = dialog && hasClose(dialog) ? dialog : dom.climb(a, hasClose);
    if (!box || /^(body|html)$/i.test(box.tagName ?? '')) continue;
    if (dom.findButton(LOBBY_CONTROL, box, { enabledOnly: false })) continue; // naik kebablasan ke lobby
    return box;
  }
  return null;
}

/** Panel chat: naik dari input "Tulis pesan…" (maks 4 level) tanpa melewati kontainer tombol ruang tunggu. */
function chatBox(dom) {
  const chat = document.querySelector('input[placeholder^="Tulis pesan" i], textarea[placeholder^="Tulis pesan" i]');
  if (!chat) return null;
  let box = chat;
  for (let p = chat.parentElement, i = 0; p && p !== document.body && i < CHAT_CLIMB_MAX; p = p.parentElement, i++) {
    if (dom.findButton(LOBBY_CONTROL, p, { enabledOnly: false })) break;
    box = p;
  }
  return box;
}

/** Teks pendek (≤ 80 karakter) dari elemen terlihat di ruang tunggu, di luar `skip`. */
function lobbyTexts(dom, skip) {
  const root = document.body;
  if (!root) return [];
  const seen = new Set();
  const out = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || seen.has(el) || !node.nodeValue.trim()) continue;
    seen.add(el);
    const raw = el.textContent;
    if (raw.length > 80 || el.closest('script, style, input, textarea, ' + NOT_LOBBY)) continue;
    if (skip.some((b) => b && b.contains(el)) || !dom.isVisible(el)) continue;
    out.push(norm(raw));
    const own = norm(node.nodeValue);
    if (own && own !== norm(raw)) out.push(own); // teks gabungan tanpa spasi tidak menyembunyikan nama
  }
  return out;
}

/**
 * Akun lain yang hadir di ruang tunggu. Nama dicari di elemen pendek di luar modal "Undang teman",
 * dialog lain, dan panel chat (dulu memakai teks body sehingga nama di daftar undangan dianggap hadir).
 * Pengaman: nama saya sendiri pasti ada di daftar pemain; kalau tidak terbaca, pengecualian chat
 * kemungkinan ikut menelan daftar pemain, jadi dihitung ulang tanpa pengecualian chat.
 * Hasil di-cache PRESENCE_CACHE_MS di ctx.memo (lebih lama dari satu tick agar tidak memindai DOM tiap tick).
 */
export const PRESENCE_CACHE_MS = 1500;

export function lobbyPresence(ctx) {
  const cache = (ctx.memo.__presence ??= { t: -Infinity, v: null });
  const now = nowMs(ctx);
  if (cache.v && now - cache.t <= PRESENCE_CACHE_MS) return cache.v;
  const { dom } = ctx;
  const invite = inviteModalBox(dom);
  let texts = lobbyTexts(dom, [invite, chatBox(dom)]);
  if (ctx.cfg.myName && !texts.some((t) => textHasName(t, ctx.cfg.myName))) texts = lobbyTexts(dom, [invite]);
  const start = dom.findButton('mulai main', document, { enabledOnly: false });
  cache.v = combinePresence({
    others: otherAccounts(ctx.cfg),
    texts,
    players: playersOf(ctx.game).map((p) => p.name),
    onlyHost: !!dom.findLeaf(/^butuh minimal 2 pemain\.?$/),
    startEnabled: !!start && !dom.isDisabled(start),
  });
  cache.t = now;
  return cache.v;
}

/**
 * Bertindak sebagai host ruang tunggu? Host asli, atau (cfg.autoStart) guest yang dipindahi kursi host oleh game
 * (host diam 30 dtk/terputus). Tombol "Mulai main"/"Mulai lagi"/"Main lagi" hanya dirender untuk host.
 */
export function actsAsHost(ctx) {
  if (ctx.cfg.role === 'host') return true;
  if (!ctx.cfg.autoStart) return false;
  return !!ctx.dom.findButton(/^(mulai main|mulai lagi|main lagi)$/, undefined, { enabledOnly: false });
}

export const pathname = () => (typeof location !== 'undefined' ? location.pathname : '/');
