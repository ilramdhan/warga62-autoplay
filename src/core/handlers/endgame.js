import { throttle, nowMs, otherAccounts } from './util.js';

const SKIP = /^lewati \d+\s*\/\s*\d+$/;
const AGAIN = /^(mulai lagi|main lagi)$/;
/** Guest di layar akhir ikut keluar bila host tak ada di room selama ini. */
const HOST_GONE_MS = 10000;
const norm = (s) =>
  String(s ?? '')
    .trim()
    .toLowerCase();

/**
 * Rencana sekali per game (memo direset tiap game baru): jeda acak sebelum Main lagi (cfg.timing.rematchDelayMs)
 * dan apakah room dibubarkan lalu dibuat ulang (peluang cfg.room.recreateChance, atau rencana pencapaian baru). Jeda acak menghindari semua akun
 * bergerak serentak (race & lonjakan beban Chromium).
 */
export function rematchPlan(cfg, rand = Math.random) {
  const [lo, hi] = cfg.timing.rematchDelayMs;
  const delay = Math.round(lo + rand() * (hi - lo));
  // Rencana pencapaian game berikutnya butuh setelan room lain (achievePlan.newRoom dari host): room dibuat ulang.
  return { delay, recreate: rand() < cfg.room.recreateChance || cfg.achievePlan?.newRoom === true };
}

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
 * roster siap (di room, terhubung, tidak AFK) selama jeda acak rematchDelayMs. Dengan peluang recreateChance host
 * justru Keluar setelah jeda itu (room dibuat ulang, semua diundang lagi). Ada yang hilang: tunggu inviteRetryMs × 3, lalu Main lagi bila hadir ≥ minStartPlayers,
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
    const t = nowMs(ctx);
    // Guest yang kebagian kursi host TIDAK menekan Main lagi: ia menunggu undangan room baru dari host.
    // Host sudah keluar (room lama tak akan dimulai lagi): ikut keluar setelah tenggang singkat (host bisa sedang
    // menyambung ulang). Daftar pemain tak terbaca = tetap menunggu (fail safe: tidak meninggalkan room tanpa bukti).
    if (ctx.cfg.role !== 'host') {
      const players = ctx.lobby?.players;
      const host = norm(ctx.cfg.hostName);
      const hostHere =
        !Array.isArray(players) || players.some((p) => p && p.connected !== false && norm(p.name) === host);
      if (hostHere) delete ctx.memo.hostGoneSince;
      else if (t - (ctx.memo.hostGoneSince ??= t) >= HOST_GONE_MS) {
        return leave(ctx, t, `Host ${ctx.cfg.hostName} sudah keluar; ikut keluar, menunggu undangan room baru.`);
      }
      return false;
    }
    if (!ctx.cfg.autoStart) return false;
    const again = findButton(AGAIN, document, { enabledOnly: false });
    if (!again) {
      // Kepemilikan room pindah ke akun lain (mis. host restart saat lobby): tak ada yang akan menekan Main lagi.
      // Cadangan bila teks tak terbaca: pemilik room (lobby.hostId) akun lain.
      const owner = ctx.lobby?.players?.find((p) => p && p.id != null && p.id === ctx.lobby.hostId);
      const otherOwns = !!owner && norm(owner.name) !== norm(ctx.cfg.myName);
      if (!ctx.dom.findLeaf(/^menunggu host memulai lagi/) && !otherOwns) return false;
      return leave(ctx, t, 'Bukan pemilik room ini; keluar untuk buat room baru dan undang ulang.');
    }
    ctx.memo.againSince ??= t;
    const plan = (ctx.memo.rematchPlan ??= rematchPlan(ctx.cfg));
    if (plan.recreate) {
      if (t - ctx.memo.againSince < plan.delay) return false;
      return leave(ctx, t, 'Bubarkan room (acak); keluar untuk buat room baru dan undang ulang.');
    }
    const info = rematchPresence(ctx.cfg, ctx.lobby);
    const late = t - ctx.memo.againSince >= ctx.cfg.timing.inviteRetryMs * 3;
    if (info && !info.missing.length) {
      ctx.memo.allReadyAt ??= t;
      if (t - ctx.memo.allReadyAt < plan.delay) return false;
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
    return leave(
      ctx,
      t,
      info
        ? `Pemain kurang (${count}/${need}); hilang: ${info.missing.join(', ')}. Keluar untuk buat room baru.`
        : 'Daftar pemain room tak terbaca; keluar untuk buat room baru dan undang ulang.',
    );
  },
};

/** Host keluar dari room lama (lalu beranda → room baru → undang ulang lewat handler home/lobby). */
async function leave(ctx, t, msg) {
  if (!throttle(ctx, 'endgame-out', 5000)) return false;
  const out = ctx.dom.findButton(/^keluar( dari room)?$/);
  // Tombol hilang / klik tidak memindahkan halaman dalam 15 dtk: pulang lewat beranda.
  ctx.memo.outAt ??= t;
  if (!out || t - ctx.memo.outAt >= 15000) return ctx.act.goHome(15000);
  ctx.act.click(out);
  ctx.log.warn(msg);
  await ctx.act.sleep(2000);
  return true;
}
