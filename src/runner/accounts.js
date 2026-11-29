/**
 * Mode per akun runner (murni): akun di `smartAccounts` main 'arena' (policy smart), sisanya `baseMode`.
 * Melempar Error berbahasa Indonesia bila config salah.
 * @param {{ accounts?: string[], smartAccounts?: string[], winnerName?: string }} raw runner.config
 * @param {string} baseMode mode hasil normalizeConfig ('grind' | 'arena' | 'normal')
 * @returns {Record<string, string>} nick -> mode
 */
export function accountModes(raw, baseMode) {
  const accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  const smart = raw.smartAccounts ?? [];
  if (!Array.isArray(smart)) throw new Error('config.smartAccounts harus berupa array nick.');
  const unknown = smart.filter((n) => !accounts.includes(n));
  if (unknown.length) throw new Error(`config.smartAccounts berisi nick di luar accounts: ${unknown.join(', ')}.`);
  if (baseMode === 'grind' && raw.winnerName && smart.includes(raw.winnerName)) {
    throw new Error(`Pemenang "${raw.winnerName}" tidak boleh ada di smartAccounts (mode grind butuh pemenang grind).`);
  }
  return Object.fromEntries(accounts.map((a) => [a, smart.includes(a) ? 'arena' : baseMode]));
}
