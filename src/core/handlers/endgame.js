import { throttle, nowMs, otherAccounts } from './util.js';

const SKIP = /^lewati \d+\s*\/\s*\d+$/;
const AGAIN = /^(mulai lagi|main lagi)$/;

/** Jeda setelah semua siap, agar guest sempat menyelesaikan layar akhirnya (Lewati/Lanjut). */
export const REMATCH_GRACE_MS = 5000;

/**
 * Akun roster (selain saya) yang siap (ada di room, connected === true, tidak AFK) dari props `lobby` (murni).
 * @returns {{present: string[], missing: string[]}|null} null bila daftar pemain room tak terbaca.
 */
export function rematchPresence(cfg, lobby) {
  if (!Array.isArray(lobby?.players)) return null;
  const norm = (s) =>
    String(s ?? '')
      .trim()
      .toLowerCase();
  const here = new Set(lobby.players.filter((p) => p && p.connected === true && !p.afk).map((p) => norm(p.name)));
  const others = otherAccounts(cfg);
  return { present: others.filter((n) => here.has(norm(n))), missing: others.filter((n) => !here.has(norm(n))) };
}

/**
 * Layar akhir: "Lewati N/M" (sekali per game), "Lanjut", lalu (hanya cfg.role host) "Main lagi" bila semua akun
 * roster siap (di room, terhubung, tidak AFK) selama REMATCH_GRACE_MS. Ada yang hilang: tunggu inviteRetryMs × 3, lalu Main lagi bila hadir ≥ minStartPlayers,
 * selain itu "Keluar" → beranda → room baru dan semua diundang ulang.
 */
export default {
  id: 'endgame',
  scope: 'game',
  priority: 22,
  detect(ctx) {
    const { findButton } = ctx.dom;
    return (
      ctx.game?.phase === 'game_over' ||
      findButton(SKIP, document, { enabledOnly: false }) ||
      findButton(/^(bagikan hasil|simpan gambar)$/) ||
      (ctx.cfg.autoStart && ctx.cfg.role === 'host' && findButton(AGAIN, document, { enabledOnly: false }))
    );
  },
  async run(ctx) {
    const { findButton, labelOf } = ctx.dom;
    const skip = findButton(SKIP, document, { enabledOnly: false });
    if (skip) {
      if (!ctx.memo.skipClicked && !skip.disabled) {
        ctx.memo.skipClicked = true;
        ctx.act.click(skip);
        ctx.log.info(`Klik "${labelOf(skip)}" (sekali).`);
        await ctx.act.sleep(800);
        return true;
      }
      return false; // jangan klik dua kali: bisa membatalkan suara lewati
    }
    const next = findButton('lanjut');
    if (next && throttle(ctx, 'endgame-lanjut', 1500)) {
      ctx.act.click(next);
      ctx.log.info('Layar akhir: Lanjut.');
      await ctx.act.sleep(1000);
      return true;
    }
    // Guest yang kebagian kursi host TIDAK menekan Main lagi: ia menunggu undangan room baru dari host.
    if (!ctx.cfg.autoStart || ctx.cfg.role !== 'host') return false;
    const again = findButton(AGAIN, document, { enabledOnly: false });
    if (!again) return false;
    const t = nowMs(ctx);
    ctx.memo.againSince ??= t;
    const info = rematchPresence(ctx.cfg, ctx.lobby);
    const late = t - ctx.memo.againSince >= ctx.cfg.timing.inviteRetryMs * 3;
    if (info && !info.missing.length) {
      ctx.memo.allReadyAt ??= t;
      if (t - ctx.memo.allReadyAt < REMATCH_GRACE_MS) return false;
    } else delete ctx.memo.allReadyAt;
    if (info && info.missing.length && !late) {
      if (throttle(ctx, 'endgame-wait', 15000)) {
        ctx.log.info(
          `Menunggu sebelum Main lagi; belum siap (tidak di room/terputus/AFK): ${info.missing.join(', ')}.`,
        );
      }
      return false;
    }
    const count = 1 + (info?.present.length ?? 0);
    const need = Math.max(2, ctx.cfg.timing.minStartPlayers);
    const ready = info && (!info.missing.length || count >= need) && !ctx.dom.isDisabled(again);
    if (ready) {
      if (!throttle(ctx, 'endgame-again', 5000)) return false;
      ctx.act.click(again);
      const who = info.present.length ? ` (${info.present.join(', ')})` : '';
      if (info.missing.length) ctx.log.warn(`${labelOf(again)} tanpa: ${info.missing.join(', ')}.`);
      ctx.log.info(`Host: ${labelOf(again)} dengan ${count} pemain${who}.`);
      await ctx.act.sleep(2500);
      return true;
    }
    // Room lama tidak bisa memuat semua akun lagi (Main lagi tak bisa mengundang): keluar, buat room baru.
    if (!throttle(ctx, 'endgame-out', 5000)) return false;
    const out = findButton(/^keluar( dari room)?$/);
    // Tombol hilang / klik tidak memindahkan halaman dalam 15 dtk: pulang lewat beranda.
    ctx.memo.outAt ??= t;
    if (!out || t - ctx.memo.outAt >= 15000) return ctx.act.goHome(15000);
    ctx.act.click(out);
    ctx.log.warn(
      info
        ? `Pemain kurang (${count}/${need}); hilang: ${info.missing.join(', ')}. Keluar untuk buat room baru.`
        : 'Daftar pemain room tak terbaca; keluar untuk buat room baru dan undang ulang.',
    );
    await ctx.act.sleep(2000);
    return true;
  },
};
