import { pathname, throttle } from './util.js';

const onHome = () => pathname() === '/' || pathname().startsWith('/online');

/**
 * Kursi masih ditahan di game yang berjalan (mis. bot pulang ke beranda saat koneksi putus):
 * modal `Kamu masih main di room KODE` -> `Kembali ke meja` (tidak pernah `Batal`); banner di /online -> `Kembali ke room`.
 */
export default {
  id: 'rejoin',
  scope: 'any',
  priority: 7,
  detect(ctx) {
    const btn = ctx.dom.findButton(/^kembali ke (meja|room)$/);
    if (btn) return btn;
    // Banner "Kamu masih punya kursi di room KODE": label tombolnya belum dicatat; pakai link ke /room/.
    if (!onHome() || !ctx.dom.pageHas?.('masih punya kursi di room')) return null;
    return ctx.dom.buttons().find((b) => String(b.getAttribute?.('href') ?? '').startsWith('/room/')) ?? null;
  },
  async run(ctx, btn) {
    if (!throttle(ctx, 'rejoin', 5000)) return false;
    ctx.act.click(btn);
    ctx.log.info('Kursi masih ditahan di game berjalan; kembali ke meja.');
    await ctx.act.sleep(1500);
    return true;
  },
};
