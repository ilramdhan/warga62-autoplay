/**
 * Rencana per game yang dipilih HOST (runner / bridge extension), bukan strategi: rencana pencapaian mode achieve
 * dan undian "Kejar kalahkan Negara". `rand` disuntikkan (Math.random di host); tanpa seed/rng game.
 */
import * as strategy from './strategy/index.js';

/** Rentang undian ronde feeder/support mulai boleh bangkrut (min 5: tidak bangkrut/kabur sebelum ronde 5). */
export const FEED_ROUND_MIN = 5;
export const FEED_ROUND_MAX = 8;

const lc = (s) =>
  String(s ?? '')
    .trim()
    .toLowerCase();

/** Id pencapaian yang sudah dicap dari event `profile` terbaru (kosong bila belum ada). */
export function doneIdsOf(profile) {
  const list = Array.isArray(profile?.achievements) ? profile.achievements : [];
  return list.filter((a) => a && a.done && a.id).map((a) => a.id);
}

/**
 * cfg = config bersama yang sudah dinormalisasi; modes = mode per akun (runner); prevRoom = room rencana sebelumnya.
 * @param {{ cfg: object, modes?: Record<string,string>, profile?: object|null, gameIndex?: number,
 *   rand?: () => number, prevRoom?: object|null }} arg
 * @returns {{ gameIndex: number, achievePlan: object|null, beatNegara: string|null }}
 */
export function planGame({ cfg, modes = {}, profile = null, gameIndex = 0, rand = Math.random, prevRoom = null }) {
  const c = cfg ?? {};
  const modeOf = (n) => modes[n] ?? c.mode;
  const roster = Array.isArray(c.roster) ? c.roster : (c.accounts ?? []);
  let achievePlan = null;
  const anyAchieve = roster.some((n) => modeOf(n) === 'achieve');
  // Impor defensif: tanpa planAchieveRun (strategi lama) mode achieve jalan tanpa rencana.
  if (anyAchieve && c.achieveTarget && typeof strategy.planAchieveRun === 'function') {
    try {
      const p = strategy.planAchieveRun({
        done: doneIdsOf(profile),
        gameIndex,
        accounts: roster.filter((n) => modeOf(n) === 'achieve'),
        target: c.achieveTarget,
      });
      // Planner hanya melihat akun achieve; kursi room tetap harus muat SEMUA roster (akun arena/grind ikut diundang).
      const room = { ...(p.room ?? {}) };
      const seats = [room.maxPlayers, c.room?.maxPlayers].filter(Number.isFinite);
      if (seats.length) room.maxPlayers = Math.max(...seats);
      achievePlan = {
        focus: p.focus ?? [],
        room,
        flags: p.flags ?? {},
        manual: p.manual ?? [],
        notes: p.notes ?? [],
        // Setelan room berganti dari game sebelumnya: host membuat room baru (Main lagi memakai setelan lama).
        newRoom: Boolean(prevRoom) && JSON.stringify(prevRoom) !== JSON.stringify(room),
      };
    } catch {
      achievePlan = null;
    }
  }
  const bn = c.beatNegaraAccount;
  const chance = Number.isFinite(c.beatNegaraChance) ? c.beatNegaraChance : 0;
  const eligible = bn && modeOf(bn) === 'arena' && roster.some((n) => lc(n) === lc(bn));
  // Tiap akun dapat ronde bangkrut acak sendiri tiap game (feeder tidak tumbang bersamaan di ronde yang sama).
  const span = FEED_ROUND_MAX - FEED_ROUND_MIN + 1;
  const feedRounds = Object.fromEntries(
    roster.map((n) => [lc(n), FEED_ROUND_MIN + Math.min(span - 1, Math.floor(rand() * span))]),
  );
  return {
    gameIndex,
    feedRounds,
    achieveTarget: c.achieveTarget || null,
    achievePlan,
    beatNegara: eligible && rand() < chance ? bn : null,
  };
}

/**
 * Patch config satu akun dari rencana game (dikirim ke bot lewat updateConfig). Host ikut menerima rencana supaya
 * preset room (peta dsb.) dipasang walau host sendiri tidak bermode achieve.
 */
export function accountPatch(plan, account, mode, isHost = false) {
  return {
    // Target yang berlaku = target saat rencana dibuat: target baru baru dipakai di game berikutnya.
    ...(mode === 'achieve' && plan?.achieveTarget ? { achieveTarget: plan.achieveTarget } : {}),
    achievePlan: mode === 'achieve' || isHost ? (plan?.achievePlan ?? null) : null,
    beatNegara: Boolean(plan?.beatNegara) && lc(plan.beatNegara) === lc(account),
    feedRound: plan?.feedRounds?.[lc(account)] ?? 0,
  };
}

// Huruf mirip (Cyrillic/Yunani) -> Latin, untuk mengenali "Negara" yang ditulis dengan homoglyph.
const HOMOGLYPHS = {
  а: 'a',
  е: 'e',
  о: 'o',
  р: 'p',
  с: 'c',
  у: 'y',
  х: 'x',
  к: 'k',
  м: 'm',
  н: 'h',
  т: 't',
  г: 'r',
  α: 'a',
  ε: 'e',
  ο: 'o',
  ρ: 'p',
  τ: 't',
  ν: 'v',
  κ: 'k',
  ι: 'i',
  η: 'n',
  γ: 'y',
};
/** Nama dinormalisasi: NFKC, lowercase, homoglyph -> Latin, tanpa karakter tak terlihat & non-huruf. */
export function normName(s) {
  return [
    ...String(s ?? '')
      .normalize('NFKC')
      .toLowerCase(),
  ]
    .map((ch) => HOMOGLYPHS[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]/g, '');
}
const isNegara = (name, id) => normName(name) === 'negara' || id === 'state';

/**
 * Akun vs Negara dari event game_over. Negara dicari di peringkat (nama "Negara", termasuk homoglyph, atau id
 * 'state'); bila tidak ada, kekayaan bersih akun dibandingkan `ev.treasury` (Kas Negara di snapshot terakhir).
 * @returns {{ rank: number|null, negaraRank: number|null, above: boolean }|null} null = tak bisa dinilai
 */
export function versusNegara(ev, nick) {
  const standings = Array.isArray(ev?.standings) ? ev.standings : [];
  const rows = (Array.isArray(ev?.ranking) ? ev.ranking : []).map((r) => {
    const id = r && typeof r === 'object' ? r.id : r;
    const name = (r && typeof r === 'object' && r.name) || standings.find((p) => p.id === id)?.name || id;
    return { id, name };
  });
  const negaraRank = rows.findIndex((x) => isNegara(x.name, x.id)) + 1;
  const rank = rows.findIndex((x) => normName(x.name) === normName(nick)) + 1;
  if (negaraRank && rank) return { rank, negaraRank, above: rank < negaraRank };
  const me = standings.find((p) => normName(p.name) === normName(nick));
  if (!me || me.bankrupt || !Number.isFinite(me.netWorth) || !Number.isFinite(ev?.treasury)) return null;
  return { rank: rank || null, negaraRank: null, above: me.netWorth > ev.treasury };
}
