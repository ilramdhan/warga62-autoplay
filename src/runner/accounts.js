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
    if (!MODES.includes(mode)) {
      throw new Error(`Mode "${mode}" untuk ${nick} tidak dikenal (${MODES.join('/')}).`);
    }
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
 * Ganti label profil (nama di config) dengan nick asli yang dibaca dari kartu profil, supaya nick boleh berganti
 * (termasuk huruf mirip/karakter tak terlihat) tanpa mengubah config. Label tanpa nick terbaca dipakai apa adanya.
 * @param {object} cfg config satu akun (hasil accountConfig)
 * @param {Map<string, string>} nicks label -> nick
 */
export function withNicks(cfg, nicks) {
  const nick = (n) => nicks.get(n) || n;
  return {
    ...cfg,
    myName: nick(cfg.myName),
    hostName: nick(cfg.hostName),
    winnerName: cfg.winnerName && nick(cfg.winnerName),
    ...(cfg.achieveTarget ? { achieveTarget: nick(cfg.achieveTarget) } : {}),
    ...(cfg.beatNegaraAccount ? { beatNegaraAccount: nick(cfg.beatNegaraAccount) } : {}),
    accounts: (cfg.accounts ?? []).map(nick),
    roster: cfg.roster && cfg.roster.map(nick),
  };
}

/**
 * Validasi runner.config persis seperti startup. Melempar Error (Bahasa Indonesia, satu masalah per baris).
 * @param {object} raw runner.config
 * @returns {{ accounts: string[], shared: object, modes: Record<string, string> }}
 */
export function planRun(raw) {
  const all = Array.isArray(raw.accounts) ? raw.accounts : [];
  // `roster` (opsional) = akun yang dijalankan & diundang; sisanya di `accounts` hanya dikenal (boleh ada di room).
  const accounts = Array.isArray(raw.roster) ? raw.roster : all;
  const outside = accounts.filter((a) => !all.includes(a));
  if (outside.length) throw new Error(`config.roster berisi akun di luar accounts: ${outside.join(', ')}.`);
  if (accounts.length < 1 || accounts.length > 8) throw new Error('Akun yang ikut main harus 1 sampai 8.');
  // Host boleh akun yang dimainkan manual (tidak dicentang ikut main): bot lalu hanya jadi guest.
  if (!raw.hostName || !all.includes(raw.hostName)) {
    throw new Error('Host harus salah satu akun milikmu.');
  }
  const base = normalizeConfig({ ...raw, myName: raw.hostName });
  // `accounts` = roster (akun yang dijalankan). `knownAccounts` (opsional) = akun milikmu lain yang boleh ada di room.
  const known = Array.isArray(raw.knownAccounts) ? raw.knownAccounts : [];
  const shared = { ...base, accounts: [...new Set([...all, ...known])], roster: accounts, hostName: raw.hostName };
  const modes = accountModes(raw, base.mode);
  const achievers = accounts.filter((a) => modes[a] === 'achieve');
  const target = base.achieveTarget;
  if (achievers.length && !accounts.includes(target)) {
    throw new Error(`Akun target Kejar Pencapaian ("${target}") harus salah satu akun yang ikut main.`);
  }
  if (achievers.length && modes[target] !== 'achieve') {
    throw new Error(`Akun target "${target}" harus bermode Kejar Pencapaian (achieve).`);
  }
  const bn = base.beatNegaraAccount;
  if (bn && !all.includes(bn)) throw new Error(`beatNegaraAccount "${bn}" tidak ada di accounts.`);
  if (bn && (modes[bn] ?? base.mode) !== 'arena') {
    throw new Error(`Kejar kalahkan Negara: akun "${bn}" harus bermode Arena pintar.`);
  }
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
/** Field room numerik (min, max): form dashboard ikut mengirimnya dari nilai bawaan. */
const ROOM_RANGES = { recreateChance: [0, 1] };

/** Field config yang berlaku di game berikutnya tanpa restart browser (dikirim ke bot saat game_over). */
export const HOT_FIELDS = ['achieveTarget', 'beatNegaraAccount', 'beatNegaraChance'];

/**
 * Terapkan isian form Pengaturan dashboard ke runner.config mentah (murni). Field lain di `raw` dipertahankan.
 * Mode per akun ditulis ke `accountModes`; `mode` = mode terbanyak, `smartAccounts` = akun arena (kompatibel lama).
 * @param {object} raw runner.config saat ini
 * @param {{ room?: object, modes?: Record<string, string>, hostName?: string, winnerName?: string,
 *   timing?: { minStartPlayers?: number }, roster?: string[], achieveTarget?: string,
 *   beatNegaraAccount?: string, beatNegaraChance?: number, headless?: boolean }} patch
 * @returns {{ config?: object, errors: string[] }}
 */
export function editConfig(raw, patch) {
  if (!isObj(patch)) return { errors: ['Isian tidak valid.'] };
  const errors = [];
  const accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  const room = { ...raw.room };
  for (const [k, v] of Object.entries(isObj(patch.room) ? patch.room : {})) {
    const range = ROOM_RANGES[k];
    if (range) {
      if (typeof v === 'number' && v >= range[0] && v <= range[1]) room[k] = v;
      else errors.push(`Nilai room.${k} harus ${range[0]} sampai ${range[1]}.`);
    } else if (!ROOM_FIELDS[k]) errors.push(`Field room.${k} tidak bisa diubah dari dashboard.`);
    else if (k === 'access' && !ROOM_FIELDS.access.includes(v)) errors.push('Akses room harus Privat atau Teman.');
    else if (!ROOM_FIELDS[k].includes(v)) errors.push(`Nilai room.${k} tidak valid: ${JSON.stringify(v)}.`);
    else room[k] = v;
  }
  if (!ROOM_FIELDS.access.includes(room.access ?? 'privat')) errors.push('Akses room harus Privat atau Teman.');
  // `modes` opsional: tanpa itu mode per akun saat ini dipertahankan (mis. hanya mengganti target).
  const modes = isObj(patch.modes) ? patch.modes : accountModesOrEmpty(raw);
  if (accounts.some((a) => !MODES.includes(modes[a]))) errors.push('Pilih mode untuk setiap akun.');
  const hot = {};
  for (const k of ['achieveTarget', 'beatNegaraAccount']) {
    if (patch[k] === undefined) continue;
    if (typeof patch[k] !== 'string' || (patch[k] && !accounts.includes(patch[k]))) {
      errors.push(`${k} harus salah satu akun (atau kosong).`);
    } else hot[k] = patch[k];
  }
  if (patch.beatNegaraChance !== undefined) {
    const c = patch.beatNegaraChance;
    if (typeof c !== 'number' || !(c >= 0 && c <= 1)) errors.push('beatNegaraChance harus angka 0 sampai 1.');
    else hot.beatNegaraChance = c;
  }
  const roster = patch.roster;
  if (roster !== undefined && !(Array.isArray(roster) && roster.every((a) => accounts.includes(a)))) {
    errors.push('Daftar akun yang ikut main tidak valid.');
  }
  if (patch.headless !== undefined && typeof patch.headless !== 'boolean') errors.push('headless harus true/false.');
  const min = patch.timing?.minStartPlayers;
  if (min !== undefined && !(Number.isInteger(min) && min >= 2 && min <= 8)) {
    errors.push('Minimal pemain untuk mulai harus 2 sampai 8.');
  }
  if (errors.length) return { errors };

  // Akun "Kejar kalahkan Negara" yang tidak lagi Arena: fitur itu dimatikan (bukan menolak Simpan).
  const bnNow = hot.beatNegaraAccount ?? raw.beatNegaraAccount;
  let bnOff = false;
  if (bnNow && isObj(patch.modes) && modes[bnNow] && modes[bnNow] !== 'arena') {
    hot.beatNegaraAccount = '';
    bnOff = true;
  }
  const count = (m) => accounts.filter((a) => modes[a] === m).length;
  const mode = MODES.reduce((best, m) => (count(m) > count(best) ? m : best));
  const config = {
    ...raw,
    ...hot,
    hostName: typeof patch.hostName === 'string' ? patch.hostName : raw.hostName,
    mode,
    smartAccounts: accounts.filter((a) => modes[a] === 'arena' && mode !== 'arena'),
    accountModes: Object.fromEntries(accounts.map((a) => [a, modes[a]])),
    ...(roster !== undefined ? { roster: accounts.filter((a) => roster.includes(a)) } : {}),
    ...(typeof patch.headless === 'boolean' ? { headless: patch.headless } : {}),
    room,
    timing: { ...raw.timing, ...(min !== undefined ? { minStartPlayers: min } : {}) },
  };
  if (typeof patch.winnerName === 'string' && count('grind')) config.winnerName = patch.winnerName;
  try {
    planRun(config);
  } catch (e) {
    return { errors: e.message.split('\n') };
  }
  const notes = bnOff ? [`Kejar kalahkan Negara dimatikan: ${bnNow} bukan Arena lagi.`] : [];
  return { config, errors: [], notes };
}

function accountModesOrEmpty(raw) {
  try {
    return accountModes(raw, normalizeConfig(raw).mode);
  } catch {
    return {};
  }
}
