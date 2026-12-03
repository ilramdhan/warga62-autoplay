import { readProfile, newlyDone, achievementKey } from '../state/profile.js';
import { pathname } from './util.js';

/** Paling sering sekali per 10 menit, plus sekali setelah game selesai. */
export const PROFILE_GAP_MS = 10 * 60 * 1000;

const path = () => pathname().replace(/\/+$/, '') || '/';
const findLink = (ctx, href) => ctx.dom.buttons().find((b) => b.getAttribute?.('href') === href) ?? null;

/** @param {{profileAt?: number, gameOverAt?: number}} s ctx.session */
export const profileDue = (s, now) =>
  !s.profileAt || now - s.profileAt >= PROFILE_GAP_MS || (s.gameOverAt ?? 0) > s.profileAt;

/**
 * Bot diam di beranda / online: buka kartu profil (link `/profil`), baca, kirim event `profile`
 * (+ `achievement` untuk pencapaian yang baru dicap), lalu kembali lewat `← Main online`. Hanya membaca.
 */
export default {
  id: 'profile-sync',
  scope: 'home',
  priority: 93,
  detect(ctx) {
    const p = path();
    if (!ctx.session || (p !== '/' && p !== '/online')) return null;
    return profileDue(ctx.session, ctx.now()) ? findLink(ctx, '/profil') : null;
  },
  async run(ctx, link) {
    const s = ctx.session;
    s.profileAt = ctx.now(); // dicatat dulu: gagal pun tidak dicoba ulang tiap tick
    ctx.act.click(link);
    const profile = await ctx.act.waitFor(() => path() === '/profil' && readProfile(document), {
      timeout: 15000,
      interval: 300,
    });
    if (profile) {
      const fresh = s.profileDone ? newlyDone(s.profileDone, profile) : [];
      for (const a of fresh) {
        const name = a.name ?? 'Pencapaian rahasia';
        ctx.emit({ type: 'achievement', ts: ctx.now(), id: a.id, name, done: true, msg: `Pencapaian dicap: ${name}` });
      }
      s.profileDone = new Set(profile.achievements.filter((a) => a.done).map(achievementKey));
      const done = profile.achievements.filter((a) => a.done).length;
      const mDone = profile.missions.filter((m) => m.done).length;
      const msg = `Profil: level ${profile.level} (${profile.xp}/${profile.xpNext} XP), pencapaian ${done}/${profile.achievements.length}, kerja bakti ${mDone}/${profile.missions.length}.`;
      ctx.emit({ type: 'profile', ts: ctx.now(), msg, ...profile });
    } else ctx.log.warn('Profil tidak terbaca; kembali.');
    ctx.dom.invalidate?.();
    const back = path() === '/profil' ? findLink(ctx, '/online') : null;
    if (back) {
      ctx.act.click(back);
      await ctx.act.waitFor(() => path() !== '/profil', { timeout: 5000 });
    }
    // Bot tidak bertindak di /profil: jangan sampai tertinggal di sana.
    if (path() === '/profil') ctx.act.goHome(0);
    return true;
  },
};
