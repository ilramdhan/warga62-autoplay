/**
 * Policy mode 'normal': lawan biasa setara Autopilot game (beli bila sisa kas ≥ Rp2 jt, bangun bila sisa ≥ Rp4 jt,
 * kocok Biasa, tanpa ambil alih, tidak meminjamkan, tolak permintaan uang & tukar tanah).
 * Tidak membaca cfg.accounts / winnerName: tidak ada perlakuan khusus untuk akun sendiri (tanpa kolusi).
 * Pilihan kartu/petak/pemain/tol memakai heuristik smart (pemain wajar juga memilih opsi yang masuk akal).
 */
import { PROVINCES, provinceOf } from '../data/board.js';
import { createSmartPolicy } from './smart.js';

export const NORMAL_MIN_BUY = 2_000_000;
export const NORMAL_MIN_BUILD = 4_000_000;

const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function createNormalPolicy(cfg = {}) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  // Flag planner (pencapaian) sengaja diabaikan: normal selalu main datar.
  const policy = createSmartPolicy({ strategy: c.strategy, explain: c.explain });
  policy.name = 'normal';
  const why = (reason, value) => {
    policy.lastReason = reason;
    try {
      c.explain?.(reason);
    } catch {}
    return value;
  };
  const cashOf = (view) => num(view?.me?.cash);

  policy.rollTarget = () => why('normal: kocok Biasa', 'biasa');

  policy.preRoll = (view) => {
    const p = view?.me;
    const bail = num(view?.fees?.bail, Infinity);
    if (p?.inJail && p.cash > NORMAL_MIN_BUY + bail) return why('normal: bayar jaminan', [{ type: 'payBail' }]);
    return why('normal: tanpa aksi sebelum kocok', []);
  };

  policy.shouldBuy = (view, { tile, price } = {}) => {
    const prov = provinceOf(tile);
    if (!prov) return why('bukan kota', false);
    const ok = cashOf(view) - num(price, PROVINCES[prov].price) >= NORMAL_MIN_BUY;
    return why(ok ? 'normal: beli (sisa kas ≥ Rp2 jt)' : 'normal: lewati (sisa kas < Rp2 jt)', ok);
  };

  policy.shouldTakeover = () => why('normal: tidak ambil alih', false);

  policy.chooseUpgrades = (view, candidates = []) => {
    let cash = cashOf(view);
    const picked = (Array.isArray(candidates) ? candidates : []).filter((t) => {
      const cost = PROVINCES[provinceOf(t)]?.upgradeCost;
      if (!cost || cash - cost < NORMAL_MIN_BUILD) return false;
      cash -= cost;
      return true;
    });
    return why(picked.length ? `normal: bangun ${picked.join(',')}` : 'normal: tidak bangun', picked);
  };

  policy.debtStep = (view, { canSell = [], canMortgage = [], canLoan, canPinjol, triedLoan } = {}) => {
    if (canSell.length) return why('normal: jual bangunan', { type: 'sell', tile: canSell[0] });
    if (canMortgage.length) return why('normal: gadai', { type: 'mortgage', tile: canMortgage[0] });
    if (canPinjol) return why('normal: Pinjol', { type: 'pinjol' });
    if (canLoan && !triedLoan) return why('normal: minta pinjaman', { type: 'requestLoan' });
    return why('normal: bangkrut', { type: 'bankrupt' });
  };

  policy.lendOffer = () => why('normal: tidak meminjamkan', null);

  policy.acceptLoan = (view, { offers = [] } = {}) => {
    const best = (Array.isArray(offers) ? offers : []).reduce(
      (a, b) => (!a || num(b?.interestPercent, Infinity) < num(a.interestPercent, Infinity) ? b : a),
      null,
    );
    return why(
      best ? `normal: terima bunga terendah dari ${best.lender}` : 'normal: tidak ada tawaran',
      best?.lender ?? null,
    );
  };

  policy.respondMoneyRequest = () => why('normal: tolak permintaan uang', false);
  policy.respondTrade = () => why('normal: tolak tukar tanah', false);

  return policy;
}
