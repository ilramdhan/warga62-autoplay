// Server dashboard runner (node:http, hanya 127.0.0.1). Pemantauan + kontrol runner/bot; TIDAK ada aksi game.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { TILES } from '../core/data/board.js';

export const TOKEN_HEADER = 'x-w62-token';
/** Perintah per akun yang boleh dikirim dari dashboard. Perintah runner (RUNNER_COMMANDS) hanya untuk `semua`. */
export const ACCOUNT_COMMANDS = ['pause', 'resume', 'restart', 'reload'];
export const RUNNER_COMMANDS = ['stop', 'stopAfterGame', 'cancelStop', 'applyConfig'];
const MAX_BODY = 32 * 1024;

/**
 * Level & pangkat dari kartu profil beranda/online game (teks yang terlihat pemain: "Level 12, Pejuang UMR").
 * @param {string[]|null} texts textContent tiap <span> di dalam link /profil
 * @returns {{ level: number, job: string }|null}
 */
export function parseLevel(texts) {
  for (const t of texts ?? []) {
    const m = /^\s*Level\s+(\d+)\s*,\s*(.+?)\s*$/.exec(String(t));
    if (m) return { level: Number(m[1]), job: m[2] };
  }
  return null;
}

/**
 * Catat hasil satu game_over ke statistik sesi akun. Event ganda (halaman dimuat ulang di layar akhir) diabaikan.
 * @param {{ played: number, wins: number, rankSum: number, last: object|null, seen?: string }} g
 * @param {string} nick
 * @param {{ round?: number, ranking?: Array<string|{id:string}>, standings?: Array<{id:string,name:string}> }} ev
 */
export function tallyGame(g, nick, ev) {
  const ids = (ev.ranking ?? []).map((r) => (r && typeof r === 'object' ? r.id : r));
  const seen = JSON.stringify([ev.round, ids]);
  if (g.seen === seen) return g;
  g.seen = seen;
  const me = (ev.standings ?? []).find((p) => String(p.name).toLowerCase() === nick.toLowerCase());
  const rank = me ? ids.indexOf(me.id) + 1 : 0;
  g.played++;
  if (rank === 1) g.wins++;
  if (rank) g.rankSum += rank;
  g.ranked = (g.ranked ?? 0) + (rank ? 1 : 0);
  g.last = { rank: rank || null, of: ids.length, round: ev.round ?? null, worth: me?.netWorth ?? null, ts: Date.now() };
  return g;
}

/** Token per-run cocok? (header kustom: form/CSRF lintas situs tidak bisa mengirimnya tanpa preflight CORS). */
export function authorized(headers, token) {
  const got = Buffer.from(String(headers?.[TOKEN_HEADER] ?? ''));
  const want = Buffer.from(String(token ?? ''));
  return want.length > 0 && got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Terjemahkan POST /api/control/<target>/<cmd> jadi daftar { nick, cmd }. null = ditolak (target/cmd tak dikenal).
 * @param {string} target nick atau 'semua'
 * @param {string} cmd
 * @param {string[]} nicks akun yang dikenal runner
 */
export function resolveControl(target, cmd, nicks) {
  if (RUNNER_COMMANDS.includes(cmd)) return target === 'semua' ? [{ nick: null, cmd }] : null;
  if (!ACCOUNT_COMMANDS.includes(cmd)) return null;
  if (target === 'semua') return nicks.map((nick) => ({ nick, cmd }));
  return nicks.includes(target) ? [{ nick: target, cmd }] : null;
}

/**
 * @param {{ port: number, getState: () => object, getShot: (nick: string) => Buffer|null,
 *   nicks: () => string[], onControl: (nick: string|null, cmd: string) => void, onPoll?: () => void,
 *   getConfig?: () => object, saveConfig?: (patch: object) => { errors: string[] },
 *   onClose?: (fn: () => void) => void, token?: string }} opts
 */
export function startDashboard(opts) {
  const token = opts.token ?? randomBytes(24).toString('hex');
  const html = readFileSync(new URL('./dashboard.html', import.meta.url), 'utf8')
    .replace('__W62_TOKEN__', token)
    .replace('__W62_TILES__', JSON.stringify(TILES.map((t) => [t.name, t.kind, t.province ?? null])));
  const server = createServer((req, res) => {
    opts.onPoll?.();
    const url = new URL(req.url, 'http://x');
    const send = (code, type, body, extra = {}) =>
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...extra }).end(body);
    if (req.method === 'POST' && url.pathname === '/api/config' && opts.saveConfig) {
      if (!authorized(req.headers, token)) return send(403, 'text/plain', 'token salah');
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size <= MAX_BODY) return chunks.push(c);
        send(413, 'text/plain', 'isian terlalu besar');
        req.destroy();
      });
      req.on('end', () => {
        let result;
        try {
          result = opts.saveConfig(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (e) {
          result = {
            errors: [e instanceof SyntaxError ? 'Isian bukan JSON yang valid.' : `Gagal menyimpan: ${e.message}`],
          };
        }
        send(
          result.errors.length ? 400 : 200,
          'application/json',
          JSON.stringify({ ok: !result.errors.length, ...result }),
        );
      });
      return;
    }
    if (req.method === 'POST') {
      const m = url.pathname.match(/^\/api\/control\/([^/]+)\/([A-Za-z]+)$/);
      if (!m) return send(404, 'text/plain', 'not found');
      if (!authorized(req.headers, token)) return send(403, 'text/plain', 'token salah');
      const list = resolveControl(decodeURIComponent(m[1]), m[2], opts.nicks());
      if (!list) return send(400, 'text/plain', 'perintah tidak dikenal');
      for (const { nick, cmd } of list) opts.onControl(nick, cmd);
      return send(200, 'application/json', JSON.stringify({ ok: true, n: list.length }));
    }
    if (req.method !== 'GET') return send(405, 'text/plain', 'method not allowed');
    const shot = url.pathname.match(/^\/shot\/(.+)\.jpg$/);
    if (url.pathname === '/') send(200, 'text/html; charset=utf-8', html, { 'x-frame-options': 'DENY' });
    else if (url.pathname === '/api/config' && opts.getConfig) {
      send(200, 'application/json', JSON.stringify(opts.getConfig()));
    } else if (url.pathname === '/api/state') send(200, 'application/json', JSON.stringify(opts.getState()));
    else if (shot && opts.getShot(decodeURIComponent(shot[1]))) {
      send(200, 'image/jpeg', opts.getShot(decodeURIComponent(shot[1])));
    } else send(404, 'text/plain', 'not found');
  });
  server.on('error', (e) => console.error(`Dashboard gagal: ${e.message}`));
  server.listen(opts.port, '127.0.0.1', () => console.log(`Dashboard: http://127.0.0.1:${server.address().port}`));
  opts.onClose?.(() => server.close());
  server.unref();
  return { server, token };
}
