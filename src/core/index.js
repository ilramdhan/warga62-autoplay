/**
 * createBot(config, host) -> { start, stop, reset, updateConfig, getStatus, getConfig }
 * host = { emit(event) }
 */
import { deepMerge, normalizeConfig, validateConfig } from './config.js';
import { createLogger } from './log.js';
import { createEngine, feedRoundOf } from './engine.js';
import { planAchievements } from './strategy/index.js';
import { ACHIEVEMENTS } from './data/achievements.js';
import { safeAccess } from './handlers/util.js';

const ROUND_FOR = (r) => (r <= 10 ? 10 : r <= 15 ? 15 : 20);

/** roomPreset dasar dari cfg.room (tanpa pencapaian): akses dijepit, rounds hanya untuk Ronde. */
function baseRoomPreset(room = {}) {
  const preset = { ...room };
  preset.access = safeAccess(room.access);
  preset.rounds = room.mode === 'ronde' ? ROUND_FOR(room.rounds ?? 15) : null;
  return preset;
}

/** Undian "Kejar kalahkan Negara" game ini (cfg.beatNegara, hanya akun arena) ikut sebagai flag policy. */
const beat = (cfg, flags) => (cfg.beatNegara ? { ...flags, beatNegara: true } : flags);

/**
 * Feeder (grind) / akun achieve menahan bangkrut sampai cfg.feedRound (acak per game dari host, min 5):
 * holdBankruptUntilRound diangkat, tidak pernah diturunkan (Juara 2 tetap 10).
 */
function withFeedRound(cfg, flags) {
  if (cfg.mode !== 'grind' && cfg.mode !== 'achieve') return flags;
  const r = feedRoundOf(cfg);
  const lift = (f = {}) => ({
    ...f,
    holdBankruptUntilRound: Math.max(r, f.holdBankruptUntilRound ?? 0, flags.holdBankruptUntilRound ?? 0),
  });
  if (cfg.mode === 'grind') return { ...flags, feeder: lift(flags.feeder) };
  return { ...flags, main: lift(flags.main), support: lift(flags.support) };
}

/**
 * Isi cfg.policyFlags dan cfg.roomPreset dari perencana pencapaian.
 * Perencana hanya dijalankan kalau pencapaian diaktifkan atau room diatur otomatis;
 * kalau tidak, flag kosong dan room apa adanya (hanya ditambah `rounds`).
 */
function withPlan(cfg) {
  const out = planned(cfg);
  return { ...out, policyFlags: withFeedRound(cfg, out.policyFlags ?? {}) };
}

function planned(cfg) {
  const roomPreset = baseRoomPreset(cfg.room);
  // Rencana per game dari host (runner / bridge extension): room dipakai host mana pun; policyFlags = {main, support}
  // apa adanya hanya untuk mode achieve. Akses room tetap dari cfg.room (rencana tidak boleh membuka room Publik).
  const p = cfg.achievePlan;
  if (p || cfg.mode === 'achieve') {
    return {
      ...cfg,
      policyFlags: cfg.mode === 'achieve' ? (p?.flags ?? {}) : beat(cfg, {}),
      roomPreset: p ? baseRoomPreset({ ...cfg.room, ...p.room, access: cfg.room?.access }) : roomPreset,
      plan: p ? { targetIds: p.focus, manual: [], weekly: [], notes: [] } : undefined,
    };
  }
  const usePlanner = cfg.achievements?.enabled === true || cfg.room?.autoByAchievement === true;
  if (!usePlanner) return { ...cfg, policyFlags: beat(cfg, {}), roomPreset };
  try {
    // Planner menghitung kursi & syarat jumlah pemain dari akun yang IKUT MAIN (roster), bukan semua akun dikenal.
    const plan = planAchievements(ACHIEVEMENTS, {}, { ...cfg, accounts: cfg.roster ?? cfg.accounts });
    return {
      ...cfg,
      policyFlags: beat(cfg, plan.policyFlags ?? {}),
      roomPreset: plan.roomPreset ?? roomPreset,
      plan: { targetIds: plan.targetIds, manual: plan.manual, weekly: plan.weekly, notes: plan.notes },
    };
  } catch {
    return { ...cfg, policyFlags: {}, roomPreset };
  }
}

/** Kesamaan struktural untuk data config (objek/array/primitif JSON). */
export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}

export function createBot(config, host) {
  let base = normalizeConfig(config);
  let cfg = withPlan(base);
  const emit = (event) => {
    try {
      host?.emit?.({ ts: Date.now(), ...event });
    } catch {
      // host bermasalah tidak boleh menghentikan bot
    }
  };
  const log = createLogger(emit, { debug: cfg.debug });
  const engine = createEngine({ getConfig: () => cfg, emit, log });
  return {
    start: () => engine.start(),
    stop: () => engine.stop(),
    reset: () => engine.reset(),
    getStatus: () => engine.getStatus(),
    getConfig: () => cfg,
    /** Gabungkan perubahan ke config aktif. Mengembalikan daftar galat validasi (kosong = valid). */
    updateConfig(partial) {
      const merged = deepMerge(base, partial ?? {});
      // Rencana achieve per game diganti utuh (deepMerge akan menyisakan flag rencana lama).
      if (partial && typeof partial === 'object' && 'achievePlan' in partial) merged.achievePlan = partial.achievePlan;
      const next = normalizeConfig(merged);
      // Config sama persis: pertahankan objek lama (engine tidak memvalidasi ulang / membuat ulang strategi).
      if (!deepEqual(next, base)) {
        base = next;
        cfg = withPlan(base);
        log.setDebug(cfg.debug);
      }
      return validateConfig(cfg);
    },
  };
}

export { DEFAULT_CONFIG, normalizeConfig, validateConfig } from './config.js';
