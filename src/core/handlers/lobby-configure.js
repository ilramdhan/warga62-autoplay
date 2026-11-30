import { ALLOWED_ACCESS } from '../config.js';
import { roomOptionLabels, actsAsHost, nowMs } from './util.js';

const ACCESS_LABEL = { privat: 'Privat', teman: 'Teman', publik: 'Publik' };

const MAX_TRIES = 4;
/** Setelah gagal diatur, pulang (room baru) bila sudah selama ini di ruang tunggu. */
export const RETRY_HOME_MS = 60000;

/**
 * Ruang tunggu (host, sekali per room): buka panel "Aturan main" ("Atur" bila perlu), pasang opsi
 * dari cfg.roomPreset (atau cfg.room), lalu tutup dengan "Selesai".
 *
 * Opsi di game adalah komponen Segmented: tiap pilihan sebuah `<label>` dengan `<input type=radio>`
 * (bukan `<button>`), terpilih = radio `checked`. Akses tak dikenal dipaksa Privat. Room Publik dijaga lobby-start
 * (tidak mulai selama ada pemain yang bukan akunmu).
 */
export default {
  id: 'lobby-configure',
  scope: 'lobby',
  priority: 80,
  detect(ctx) {
    // Gagal diatur: room ini tidak akan dimulai; pulang lebih cepat dari tenggat ruang tunggu dan coba room baru.
    if (ctx.memo.configured === 'failed') {
      const since = ctx.memo.lobbySince;
      return since != null && nowMs(ctx) - since >= RETRY_HOME_MS ? { home: true } : null;
    }
    if (ctx.memo.configured || !actsAsHost(ctx)) return null;
    return ctx.dom.inLobby() ? { ok: true } : null;
  },
  async run(ctx, detected) {
    if (detected?.home) {
      if (!ctx.act.goHome(15000)) return false;
      ctx.log.warn('Room gagal diatur; kembali ke beranda untuk membuat room baru.');
      return true;
    }
    const { findButton, optionByText, optionChecked, climb, fieldsetByLegend } = ctx.dom;
    ctx.memo.configTries = (ctx.memo.configTries ?? 0) + 1;
    if (ctx.memo.configTries > MAX_TRIES) {
      ctx.memo.configured = 'failed';
      ctx.log.error('Gagal mengatur room setelah beberapa percobaan; lanjut tanpa mengubah setelan.');
      return false;
    }

    const room = { ...ctx.cfg.room, ...(ctx.cfg.roomPreset ?? {}) };
    if (!ALLOWED_ACCESS.includes(room.access)) {
      ctx.log.warn(`Akses room "${room.access}" tidak diizinkan; memakai Privat.`);
      room.access = 'privat';
    }

    // Pastikan panel setelan terlihat (opsi radio ada); kalau belum, klik "Atur".
    const settingsVisible = () => optionByText('Privat') || optionByText('Teman') || optionByText('Survival');
    if (!settingsVisible()) {
      const open = findButton('atur');
      // Bukan pemilik room (mis. kembali ke meja setelah kepemilikan pindah ke akun lain): tanpa "Atur" & "Mulai main".
      // Jangan dianggap gagal (memicu pulang -> rejoin -> loop); tunggu pemilik memulai.
      if (!open && !findButton('mulai main', undefined, { enabledOnly: false })) {
        ctx.memo.configured = 'not-owner';
        ctx.log.info('Bukan pemilik room ini; menunggu pemilik memulai.');
        return true;
      }
      if (open) {
        ctx.act.click(open);
        await ctx.act.waitFor(() => settingsVisible(), { timeout: 3000 });
      }
    }
    const anchor = settingsVisible();
    if (!anchor) {
      ctx.log.warn('Panel aturan main tidak terbuka.');
      return false;
    }

    // Pasang tiap opsi lewat label radio-nya (lewati yang sudah terpilih).
    for (const { key, label, legend } of roomOptionLabels(room)) {
      // Label ganda (Santai/Normal ada di Tempo & Tingkat kesulitan): cari di fieldset grupnya. Tanpa grup = lewati.
      const scope = legend ? fieldsetByLegend?.(legend) : document;
      const el = scope ? optionByText(label, scope) : null;
      if (!el) {
        ctx.log.warn(`Opsi "${label}" (${key}) tidak ditemukan.`);
        continue;
      }
      if (optionChecked(el) === true) continue;
      ctx.act.click(el);
      await ctx.act.sleep(250);
    }

    // Keamanan akses (fail closed): aman HANYA bila opsi yang diinginkan terlihat dan jelas terpilih,
    // dan Publik tidak terpilih kecuali memang diminta. Opsi tak ditemukan / status tak terbaca = tidak aman.
    const publicOn = optionChecked(optionByText('Publik')) === true;
    const wanted = optionByText(ACCESS_LABEL[room.access]);
    ctx.memo.accessUnsafe = (publicOn && room.access !== 'publik') || wanted == null || optionChecked(wanted) !== true;
    ctx.memo.publicRoom = room.access === 'publik';

    // Tutup panel dengan "Selesai" (simpan), fallback "Tutup".
    const box = climb(anchor, (p) => findButton(/^(selesai|tutup)$/, p)) ?? document;
    const close = findButton('selesai', box) || findButton('selesai') || findButton('tutup', box);
    if (close) {
      ctx.act.click(close);
      await ctx.act.sleep(500);
    }

    if (ctx.memo.accessUnsafe) {
      ctx.log.error(`Akses room tidak sesuai setelan (${room.access}); tidak akan memulai. Periksa setelan akses.`);
      return true;
    }
    ctx.memo.configured = 'ok';
    ctx.log.info(
      `Room diatur: akses ${room.access}, ${room.difficulty}, modal ${room.startingCash} jt, maks ${room.maxPlayers} pemain, peta ${room.map}.`,
    );
    return true;
  },
};
