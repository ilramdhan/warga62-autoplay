import { nowMs, pathname, throttle } from './util.js';

/** Tunggu pindah ke room / ruang tunggu setelah klik "Buat room" (halaman bisa lambat). */
export const CREATE_WAIT_MS = 15000;
/** Jeda minimal antar klik "Buat room" walau halaman belum pindah, agar tidak membuat beberapa room. */
export const CREATE_GUARD_MS = 20000;

/** Gagal "Buat room" berturut-turut sebelum /online dimuat ulang (paling sering sekali per `RELOAD_GAP_MS`). */
export const CREATE_FAILS_RELOAD = 3;
const RELOAD_GAP_MS = 300000;

const onOnline = () => pathname().replace(/\/+$/, '') === '/online';

/** Halaman /online: host klik "Buat room". Tidak menyentuh daftar room publik atau input kode. */
export default {
  id: 'online',
  scope: 'home',
  priority: 95,
  detect: (ctx) => ctx.cfg.role === 'host' && onOnline() && ctx.dom.findButton('buat room'),
  async run(ctx, btn) {
    const last = ctx.memo.roomCreateAt;
    if (last != null && nowMs(ctx) - last < CREATE_GUARD_MS) return false;
    if (!throttle(ctx, 'online', 4000)) return false;
    ctx.memo.roomCreateAt = nowMs(ctx);
    ctx.act.click(btn);
    ctx.log.info('Membuat room baru.');
    const moved = await ctx.act.waitFor(() => !onOnline() || ctx.dom.inLobby?.(), {
      timeout: CREATE_WAIT_MS,
      interval: 250,
    });
    if (moved) {
      ctx.memo.roomCreateFails = 0;
      return true;
    }
    const fails = (ctx.memo.roomCreateFails = (ctx.memo.roomCreateFails ?? 0) + 1);
    ctx.log.warn('Room belum terbuka setelah klik "Buat room"; menunggu sebelum mencoba lagi.');
    // Modal/banner "masih main di room" ditangani handler rejoin; tanpa itu halaman mungkin basi: muat ulang.
    if (fails >= CREATE_FAILS_RELOAD && ctx.act.reload?.(RELOAD_GAP_MS)) {
      ctx.memo.roomCreateFails = 0;
      ctx.log.warn(`"Buat room" gagal ${fails}x; memuat ulang halaman Main Online.`);
    }
    return true;
  },
};
