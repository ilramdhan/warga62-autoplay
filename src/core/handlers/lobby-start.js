import { nowMs, lobbyPresence, throttle, inviteModalBox, actsAsHost, foreignPlayers } from './util.js';
import { playersOf } from '../state/reader.js';

/**
 * Ruang tunggu (host): "Mulai main" bila cukup akun hadir — semua akun, atau minimal
 * `minStartPlayers` setelah jendela undangan (inviteRetryMs sejak undangan pertama) lewat.
 * Tenggat cadangan: belum lengkap & di bawah minStartPlayers setelah watchdogMs di ruang tunggu → mulai dengan yang
 * hadir (≥ 2) sambil memperingatkan siapa yang hilang.
 * Kehadiran dibaca dari daftar pemain ruang tunggu, BUKAN teks body (modal Undang teman memuat nama juga).
 */
export default {
  id: 'lobby-start',
  scope: 'lobby',
  priority: 84,
  detect(ctx) {
    if (!ctx.cfg.autoStart || !ctx.dom.inLobby() || inviteModalBox(ctx.dom) || !actsAsHost(ctx)) return null;
    return ctx.dom.findButton('mulai main');
  },
  async run(ctx, btn) {
    if (ctx.memo.accessUnsafe || ctx.memo.configured !== 'ok') {
      if (throttle(ctx, 'start-blocked', 30000)) {
        ctx.log.warn('Menunggu pengaturan room (akses sesuai setelan) sebelum mulai.');
      }
      return false;
    }
    // Room Publik + trustRoom: pemilik yang verifikasi & menekan "Mulai main" sendiri.
    if (ctx.memo.publicRoom && ctx.cfg.trustRoom) {
      if (throttle(ctx, 'public-manual', 60000)) {
        ctx.log.info('Room publik: cek pemain, kick yang bukan akunmu, lalu tekan Mulai main sendiri.');
      }
      return false;
    }
    // Room Publik: orang asing bisa masuk. Mulai HANYA bila daftar pemain terbaca dan semuanya akunmu (fail closed).
    if (ctx.memo.publicRoom) {
      const names = playersOf(ctx.game)
        .map((p) => String(p.name ?? '').trim())
        .filter(Boolean);
      const foreign = foreignPlayers(names, ctx.cfg.accounts);
      if (!names.length || foreign.length) {
        if (throttle(ctx, 'public-guard', 30000)) {
          ctx.log.warn(
            foreign.length
              ? `Room publik: ada pemain bukan akunmu (${foreign.join(', ')}); tidak mulai. Kick manual dulu.`
              : 'Room publik: daftar pemain tidak terbaca; tidak mulai otomatis.',
          );
        }
        return false;
      }
    }
    const { present, missing, count } = lobbyPresence(ctx);
    const all = missing.length === 0;
    const windowPassed =
      ctx.memo.firstInviteAt != null && nowMs(ctx) - ctx.memo.firstInviteAt >= ctx.cfg.timing.inviteRetryMs;
    const need = Math.max(2, ctx.cfg.timing.minStartPlayers);
    if (present.length === 0 && count >= 2 && throttle(ctx, 'presence-unread', 120000)) {
      ctx.log.warn('"Mulai main" aktif tapi nama pemain tidak terbaca di ruang tunggu; kehadiran ditebak minimal 2.');
    }
    // Tenggat cadangan (minStartPlayers tinggi): akun rusak tidak boleh menahan room selamanya.
    const overdue =
      !all &&
      count >= 2 &&
      ctx.memo.lobbySince != null &&
      nowMs(ctx) - ctx.memo.lobbySince >= ctx.cfg.timing.watchdogMs;
    if (overdue && count < need) {
      if (!throttle(ctx, 'start', 4000)) return false;
      ctx.act.click(btn);
      ctx.log.warn(`Terlalu lama menunggu; mulai dengan ${count}/${need} pemain tanpa: ${missing.join(', ')}.`);
      await ctx.act.sleep(2000);
      return true;
    }
    if (count < need || !(all || windowPassed)) {
      if (throttle(ctx, 'start-wait', 30000)) {
        ctx.log.info(`Menunggu pemain (${count}/${need}); belum hadir: ${missing.join(', ') || '-'}.`);
      }
      return false;
    }
    if (!throttle(ctx, 'start', 4000)) return false;
    ctx.act.click(btn);
    const who = present.length ? ` (${present.join(', ')})` : '';
    ctx.log.info(`Mulai main dengan ${count} pemain${who}.`);
    await ctx.act.sleep(2000);
    return true;
  },
};
