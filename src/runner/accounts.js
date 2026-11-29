// Logika config runner yang murni (dipakai saat startup dan saat menyimpan dari dashboard).
import {
  CASH_OPTIONS,
  DIFFICULTIES,
  MAPS,
  MODES,
  PLAYER_OPTIONS,
  ROOM_MODES,
  ROUND_OPTIONS,
  TEMPOS,
  normalizeConfig,
  validateConfig,
} from '../core/config.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Mode per akun runner (murni). Prioritas: `accountModes[nick]`, lalu `smartAccounts` ('arena'), lalu `baseMode`.
 * Melempar Error berbahasa Indonesia bila config salah.
 * @param {{ accounts?: string[], smartAccounts?: string[], accountModes?: Record<string, string>,
 *   winnerName?: string }} raw runner.config
 * @param {string} baseMode mode hasil normalizeConfig ('grind' | 'arena' | 'normal')
 * @returns {Record<string, string>} nick -> mode
 */
export function accountModes(raw, baseMode) {
  const accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  const smart = raw.smartAccounts ?? [];
  if (!Array.isArray(smart)) throw new Error('config.smartAccounts harus berupa array nick.');
  const unknown = smart.filter((n) => !accounts.includes(n));
  if (unknown.length) throw new Error(`config.smartAccounts berisi nick di luar accounts: ${unknown.join(', ')}.`);
  const map = raw.accountModes ?? {};
  if (!isObj(map)) throw new Error('config.accountModes harus berupa objek {nick: mode}.');
  for (const [nick, mode] of Object.entries(map)) {
    if (!accounts.includes(nick)) throw new Error(`config.accountModes berisi nick di luar accounts: ${nick}.`);
    if (!MODES.includes(mode)) throw new Error(`Mode "${mode}" untuk ${nick} tidak dikenal (grind/arena/normal).`);
  }
  const modes = Object.fromEntries(accounts.map((a) => [a, map[a] ?? (smart.includes(a) ? 'arena' : baseMode)]));
  const w = raw.winnerName;
  if (w && modes[w] && modes[w] !== 'grind' && Object.values(modes).includes('grind')) {
    throw new Error(`Pemenang "${w}" harus bermode grind (akun grind butuh pemenang grind).`);
  }
  return modes;
}

/** Config satu akun dari config bersama (myName/role/mode diisi per akun). */
export function accountConfig(base, account, mode = base.mode) {
  const cfg = structuredClone(base);
  delete cfg.headless;
  cfg.myName = account;
  cfg.mode = mode;
  cfg.role = account === base.hostName ? 'host' : 'guest';
  cfg.enabled = true;
  return normalizeConfig(cfg);
}

/**
 * Validasi runner.config persis seperti startup. Melempar Error (Bahasa Indonesia, satu masalah per baris).
 * @param {object} raw runner.config
 * @returns {{ accounts: string[], shared: object, modes: Record<string, string> }}
 */
export function planRun(raw) {
  const accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  if (accounts.length < 2 || accounts.length > 8) throw new Error('config.accounts harus berisi 2 sampai 8 nick.');
  if (!raw.hostName || !accounts.includes(raw.hostName)) {
    throw new Error('config.hostName harus salah satu dari accounts.');
  }
  const base = normalizeConfig({ ...raw, myName: raw.hostName });
  // `accounts` = roster (akun yang dijalankan). `knownAccounts` (opsional) = akun milikmu lain yang boleh ada di room.
  const known = Array.isArray(raw.knownAccounts) ? raw.knownAccounts : [];
  const shared = { ...base, accounts: [...accounts, ...known], roster: accounts, hostName: raw.hostName };
  const modes = accountModes(raw, base.mode);
  const problems = accounts.flatMap((acc) =>
    validateConfig(accountConfig(shared, acc, modes[acc])).map((e) => `[${acc}] ${e}`),
  );
  if (problems.length) throw new Error(problems.join('\n'));
  return { accounts, shared, modes };
}

const ROOM_FIELDS = {
  access: ['privat', 'teman'], // dashboard tidak membuka room Publik (lihat .claude/rules/game-integrity.md)
  mode: ROOM_MODES,
  rounds: ROUND_OPTIONS,
  difficulty: DIFFICULTIES,
  startingCash: CASH_OPTIONS,
  maxPlayers: PLAYER_OPTIONS,
  tempo: TEMPOS,
  map: MAPS,
  awards: [true, false],
  autoByAchievement: [true, false],
};

/**
 * Terapkan isian form Pengaturan dashboard ke runner.config mentah (murni). Field lain di `raw` dipertahankan.
 * Mode per akun ditulis ke `accountModes`; `mode` = mode terbanyak, `smartAccounts` = akun arena (kompatibel lama).
 * @param {object} raw runner.config saat ini
 * @param {{ room?: object, modes?: Record<string, string>, hostName?: string, winnerName?: string,
 *   timing?: { minStartPlayers?: number } }} patch
 * @returns {{ config?: object, errors: string[] }}
 */
export function editConfig(raw, patch) {
  if (!isObj(patch)) return { errors: ['Isian tidak valid.'] };
  const errors = [];
  const accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  const room = { ...raw.room };
  for (const [k, v] of Object.entries(isObj(patch.room) ? patch.room : {})) {
    if (!ROOM_FIELDS[k]) errors.push(`Field room.${k} tidak bisa diubah dari dashboard.`);
    else if (k === 'access' && !ROOM_FIELDS.access.includes(v)) errors.push('Akses room harus Privat atau Teman.');
    else if (!ROOM_FIELDS[k].includes(v)) errors.push(`Nilai room.${k} tidak valid: ${JSON.stringify(v)}.`);
    else room[k] = v;
  }
  if (!ROOM_FIELDS.access.includes(room.access ?? 'privat')) errors.push('Akses room harus Privat atau Teman.');
  const modes = isObj(patch.modes) ? patch.modes : {};
  if (accounts.some((a) => !MODES.includes(modes[a]))) errors.push('Pilih mode untuk setiap akun.');
  const min = patch.timing?.minStartPlayers;
  if (min !== undefined && !(Number.isInteger(min) && min >= 2 && min <= 8)) {
    errors.push('Minimal pemain untuk mulai harus 2 sampai 8.');
  }
  if (errors.length) return { errors };

  const count = (m) => accounts.filter((a) => modes[a] === m).length;
  const mode = MODES.reduce((best, m) => (count(m) > count(best) ? m : best));
  const config = {
    ...raw,
    hostName: typeof patch.hostName === 'string' ? patch.hostName : raw.hostName,
    mode,
    smartAccounts: accounts.filter((a) => modes[a] === 'arena' && mode !== 'arena'),
    accountModes: Object.fromEntries(accounts.map((a) => [a, modes[a]])),
    room,
    timing: { ...raw.timing, ...(min !== undefined ? { minStartPlayers: min } : {}) },
  };
  if (typeof patch.winnerName === 'string' && count('grind')) config.winnerName = patch.winnerName;
  try {
    planRun(config);
  } catch (e) {
    return { errors: e.message.split('\n') };
  }
  return { config, errors: [] };
}
