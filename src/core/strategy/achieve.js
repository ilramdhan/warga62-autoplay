/**
 * Mode 'achieve' (Kejar Pencapaian): satu akun utama (cfg.achieveTarget) mengejar SEMUA pencapaian, akun lain
 * (support) membantu. Hanya room privat berisi akun sendiri.
 *
 * - planAchieveRun(): murni, pilih target game berikutnya -> preset room + flag {main, support}.
 * - createAchievePolicy(cfg): pakai ulang grind (main = pemenang, support = feeder). Game "akun utama harus bangkrut"
 *   membalik arah: main menjadi feeder ke satu support, support main smart biasa.
 */
import { ACHIEVEMENTS, MAPS } from '../data/achievements.js';
import { planAchievements } from './planner.js';
import { createGrindPolicy, MIN_SEND } from './grind.js';
import { createSmartPolicy } from './smart.js';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
/** Flag tingkat game: berlaku untuk main dan support sekaligus. */
const GAME_KEYS = ['holdBankruptUntilRound', 'minRounds', 'awards'];

/**
 * Peta flag katalog -> {main, support}. `a.achieve` (bila ada) menang; selain itu: flag umum & `winner` -> main,
 * `feeder` -> support, flag tingkat game -> keduanya.
 */
export function achieveFlagsFor(a) {
  if (isObj(a?.achieve)) return { main: { ...a.achieve.main }, support: { ...a.achieve.support } };
  const { winner = {}, feeder = {}, ...common } = a?.flags ?? {};
  const game = Object.fromEntries(GAME_KEYS.filter((k) => k in common).map((k) => [k, common[k]]));
  const mine = Object.fromEntries(Object.entries(common).filter(([k]) => !GAME_KEYS.includes(k)));
  return { main: { ...game, ...mine, ...winner }, support: { ...game, ...feeder } };
}

const doneSet = (done) => {
  const list = done instanceof Set ? [...done] : Array.isArray(done) ? done : [];
  return new Set(list.map((d) => (isObj(d) ? (d.done ? d.id : null) : d)).filter(Boolean));
};

/**
 * @param {{done?: Set<string>|Array<string|{id,done}>, gameIndex?: number, accounts?: string[], target?: string}} [arg]
 * @returns {{focus:string[], room:object, flags:{main:object, support:object}, manual:string[], notes:string[]}}
 */
export function planAchieveRun({ done, gameIndex = 0, accounts = [], target = '' } = {}) {
  const fin = doneSet(done);
  const n = Number.isInteger(gameIndex) && gameIndex >= 0 ? gameIndex : 0;
  const accs = Array.isArray(accounts) ? accounts.map(String) : [];
  // Katalog semu: flag main/support disimpan di kunci winner/feeder supaya planner (bentrok, merge) dipakai ulang.
  const catalog = ACHIEVEMENTS.map((a) => {
    const { main, support } = achieveFlagsFor(a);
    const game = Object.fromEntries(GAME_KEYS.filter((k) => k in main).map((k) => [k, main[k]]));
    return { ...a, flags: { ...game, winner: main, feeder: support } };
  });
  const progress = Object.fromEntries([...fin].map((id) => [id, { done: true }]));
  // Turis Domestik: peta berganti tiap game (progres per peta tidak terbaca dari profil).
  progress['turis-domestik'] = { ...progress['turis-domestik'], progress: n };
  const plan = planAchievements(catalog, progress, {
    mode: 'achieve',
    accounts: accs,
    achievements: { rotate: n, maxTargets: 3 },
  });
  const pf = plan.policyFlags;
  const game = Object.fromEntries(GAME_KEYS.filter((k) => k in pf).map((k) => [k, pf[k]]));
  const flags = { main: { ...game, ...pf.winner }, support: { ...game, ...pf.feeder } };
  const notes = [...plan.notes];
  const focus = [...plan.targetIds];
  const room = { ...plan.roomPreset };
  // Peta tidak bentrok dengan target lain: selama Turis Domestik belum selesai, peta selalu berputar.
  if (!fin.has('turis-domestik') && !focus.includes('turis-domestik') && room.map === 'acak') {
    room.map = MAPS[n % MAPS.length];
    focus.push('turis-domestik');
  }
  if (target && accs.length && !accs.includes(String(target))) {
    notes.push(`akun utama ${target} tidak ada di daftar akun`);
  }
  if (accs.length < 2) notes.push('mode Kejar Pencapaian butuh minimal 2 akun (1 utama + support)');
  return { focus, room, flags, manual: plan.manual.map((m) => m.id), notes };
}

/**
 * @param {object} cfg cfg.achieveRole 'main'|'support', cfg.achieveTarget (nick utama; fallback winnerName / myName),
 *   cfg.policyFlags = {main, support} dari planAchieveRun (atau flag datar untuk peran ini), cfg.accounts, cfg.myName.
 */
export function createAchievePolicy(cfg = {}) {
  const c = isObj(cfg) ? cfg : {};
  const role = c.achieveRole === 'support' ? 'support' : 'main';
  const raw = isObj(c.policyFlags) ? c.policyFlags : {};
  const split = isObj(raw.main) || isObj(raw.support);
  const { main: rawMain = {}, support: rawSupport = {}, ...common } = raw;
  const mainF = split ? { ...common, ...rawMain } : role === 'main' ? raw : {};
  const supF = split ? { ...common, ...rawSupport } : role === 'support' ? raw : {};
  const target = String(c.achieveTarget ?? c.winnerName ?? (role === 'main' ? (c.myName ?? '') : ''));
  const accounts = Array.isArray(c.accounts) ? c.accounts.map(String) : [];
  const helper = accounts.find((a) => a !== target) ?? ''; // penerima kas saat main sengaja bangkrut

  const selfBankrupt = Boolean(mainF.selfBankrupt);
  // Sultan Semalam: utama menimbun kas sampai hoardCash (support menyuap), baru setelah itu sengaja bangkrut.
  const hoard = typeof mainF.hoardCash === 'number' && mainF.hoardCash > 0 ? mainF.hoardCash : 0;
  // Support tanpa tugas menyuap (game main-bangkrut) main smart biasa: tidak berkolusi.
  if (role === 'support' && (supF.noFeed || (selfBankrupt && !hoard))) {
    return tag(createSmartPolicy({ ...c, policyFlags: supF }));
  }

  // Peran grind: "pemenang" = penerima aliran kas. Normalnya main; saat main harus bangkrut, support pertama.
  const { hoardCash: _h, selfBankrupt: _s, ...mainRest } = mainF;
  const feedMain = make(target, { winner: mainRest, feeder: supF });
  const bankruptMain = make(helper, { feeder: { ...mainF }, winner: {} }); // main = feeder tanpa tahan bangkrut
  if (!selfBankrupt) return role === 'main' ? withSend(feedMain.policy) : feedMain.policy;
  if (!hoard) return bankruptMain.policy;

  // Hoard (Sultan Semalam): fase 1 utama menimbun (support menyuap, utama tidak beli/bangun); fase 2 setelah kas
  // utama pernah ≥ hoard: utama mengirim semua kas ke support & bangkrut, support main smart (tidak menyuap balik).
  // ponytail: puncak kas utama diingat di closure, reset saat ronde mundur (game baru).
  const smartSupport = role === 'support' ? createSmartPolicy({ ...c, policyFlags: supF }) : null;
  let peak = 0;
  let lastRound = 0;
  const policy = { name: 'achieve', role, lastReason: '' };
  for (const m of Object.keys(feedMain.policy)) {
    if (typeof feedMain.policy[m] !== 'function') continue;
    policy[m] = (view, arg) => {
      const round = Number(view?.round) || 0;
      if (round < lastRound) peak = 0;
      lastRound = round;
      const mainCash = role === 'main' ? view?.me?.cash : view?.player?.(target)?.cash;
      peak = Math.max(peak, Number(mainCash) || 0);
      const rich = peak >= hoard;
      let out;
      if (role === 'support') out = (rich ? smartSupport : feedMain.policy)[m](view, arg);
      else if (!rich && ['shouldBuy', 'shouldTakeover'].includes(m)) out = false;
      else if (!rich && m === 'chooseUpgrades') out = [];
      else out = (rich ? bankruptMain : feedMain).policy[m](view, arg);
      policy.lastReason = rich
        ? `${role}: kas utama pernah ${peak}, utama sengaja bangkrut (Sultan Semalam)`
        : `${role}: timbun kas utama ${peak}/${hoard}`;
      return out;
    };
  }
  return policy;

  /** Policy grind dengan peran ditempel berdasar nick (view dibangun engine dengan mode 'achieve'). */
  function make(winnerName, policyFlags) {
    const grind = createGrindPolicy({ ...c, mode: 'grind', winnerName, policyFlags });
    const byName = (view, id) => {
      const p = view.player?.(id);
      return Boolean(p) && (p.name === winnerName || p.id === winnerName);
    };
    const cache = new WeakMap();
    const withRoles = (view) => {
      if (!isObj(view) || !winnerName) return view;
      if (cache.has(view)) return cache.get(view);
      const isWinner = (id) => byName(view, id);
      const isFeeder = (id) => {
        const p = view.player?.(id);
        if (!p || isWinner(p.id)) return false;
        return accounts.length === 0 || accounts.includes(p.name) || accounts.includes(String(p.id));
      };
      const winner = (view.allPlayers ?? []).find((p) => isWinner(p.id)) ?? null;
      const out = { ...view, mode: 'grind', isWinner, isFeeder, winner };
      cache.set(view, out);
      return out;
    };
    const policy = { name: 'achieve', role, lastReason: '' };
    for (const m of Object.keys(grind)) {
      if (typeof grind[m] !== 'function') continue;
      policy[m] = (view, arg) => {
        const out = grind[m](withRoles(view), arg);
        policy.lastReason = `${role}: ${grind.lastReason}`;
        return out;
      };
    }
    return { policy };
  }

  // Transfer Tanpa Kembali (Rp10 jt total): di ronde ≤ 3 main mengirim separuh kas ke support; support (feeder)
  // mengalirkannya kembali, jadi kas main tidak hilang.
  function withSend(policy) {
    if (!mainF.sendToSupport || !helper) return policy;
    const preRoll = policy.preRoll;
    policy.preRoll = (view, arg) => {
      const actions = preRoll(view, arg);
      const amount = Math.floor((Number(view?.me?.cash) || 0) / 2 / MIN_SEND) * MIN_SEND;
      if (view?.me && view.round <= 3 && amount >= MIN_SEND) {
        policy.lastReason = `main: kirim ${amount} ke ${helper} (Transfer Tanpa Kembali)`;
        return [...(Array.isArray(actions) ? actions : []), { type: 'send', to: helper, amount }];
      }
      return actions;
    };
    return policy;
  }

  function tag(p) {
    const out = { name: 'achieve', role, lastReason: '' };
    for (const [m, fn] of Object.entries(p)) {
      if (typeof fn !== 'function') continue;
      out[m] = (view, arg) => {
        const r = fn(view, arg);
        out.lastReason = `${role}: ${p.lastReason}`;
        return r;
      };
    }
    return out;
  }
}
