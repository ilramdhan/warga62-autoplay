/**
 * Pemain simulasi. `bot` = Policy bot asli (src/core/strategy) membaca View dari state simulator; lawan lain
 * meniru gaya manusia yang umum supaya strategi diuji di meja yang beragam.
 */
import { buildView } from '../src/core/state/view.js';
import { createPolicy } from '../src/core/strategy/index.js';

const DIFF_KEY = { easy: 'santai', medium: 'normal', hard: 'inflasi', extreme: 'krismon' };

/** Bot asli. cfg = config bot (mode, strategy, winnerName, accounts, …). */
export function botAgent(cfg = {}) {
  const policy = createPolicy({ mode: 'arena', ...cfg });
  return {
    kind: cfg.label ?? `bot-${cfg.mode ?? 'arena'}`,
    decide(game, pid, method, arg) {
      const g = game.gameObject();
      g.settings = { ...g.settings, mode: g.settings.mode === 'rounds' ? 'rounds' : 'survival' };
      const view = buildView(g, pid, { ...cfg, myName: game.s.players[pid].name });
      const fn = policy[method];
      if (typeof fn !== 'function') return undefined;
      return arg === undefined ? fn(view) : fn(view, arg);
    },
  };
}

/**
 * Lawan heuristik. Parameter:
 * - minCash: sisa kas minimum setelah beli/bangun (Autopilot game = Rp2 jt beli, Rp4 jt bangun)
 * - takeover: mau mengambil alih; lend: bunga yang ditawarkan (null = tidak meminjamkan)
 * - level: zona kocok tetap ('perfect' | 'biasa' | 'cupu' | 'random')
 */
export function heuristicAgent({
  kind,
  minBuy = 2e6,
  minBuild = 4e6,
  takeover = false,
  lend = null,
  level = 'biasa',
  keep = false,
  buyProb = 1,
} = {}) {
  return {
    kind,
    decide(game, pid, method, arg) {
      const p = game.s.players[pid];
      const rng = game.rng;
      switch (method) {
        case 'rollTarget':
          return level === 'random' ? ['perfect', 'biasa', 'cupu'][rng.int(0, 2)] : level;
        case 'preRoll':
          return p.jailTurns !== null && p.cash > minBuy + game.diff.jail_bail ? [{ type: 'payBail' }] : [];
        case 'shouldBuy':
          return p.cash - arg.price >= minBuy && (buyProb >= 1 || rng.next() < buyProb);
        case 'shouldTakeover':
          return takeover && p.cash - arg.price >= minBuy;
        case 'chooseUpgrades': {
          let cash = p.cash;
          return arg.filter((t) => {
            const c = game.prov(t).upgrade_cost;
            if (cash - c < minBuild) return false;
            cash -= c;
            return true;
          });
        }
        case 'chooseToll':
          return arg[0];
        case 'chooseOption':
          return 0;
        case 'chooseTile':
          return arg.candidates[0] ?? null;
        case 'choosePlayer':
          return arg.candidates[0];
        case 'useKeepCard':
          return keep;
        case 'jokiDadu':
          return null;
        case 'debtStep':
          if (arg.canSell.length) return { type: 'sell', tile: arg.canSell[0] };
          if (arg.canMortgage.length) return { type: 'mortgage', tile: arg.canMortgage[0] };
          if (arg.canPinjol) return { type: 'pinjol' };
          if (arg.canLoan) return { type: 'requestLoan' };
          return { type: 'bankrupt' };
        case 'lendOffer':
          return lend !== null && p.cash - arg.amount >= minBuy ? lend : null;
        case 'acceptLoan':
          return (
            arg.offers.reduce((a, b) => (!a || b.interestPercent < a.interestPercent ? b : a), null)?.lender ?? null
          );
        default:
          return undefined;
      }
    },
  };
}

/** Profil lawan: mewakili tipe pemain manusia yang umum di meja. */
export const OPPONENTS = {
  autopilot: () => heuristicAgent({ kind: 'autopilot', minBuy: 2e6, minBuild: 4e6, level: 'biasa' }),
  agresif: () =>
    heuristicAgent({ kind: 'agresif', minBuy: 0, minBuild: 0, takeover: true, lend: 25, level: 'perfect', keep: true }),
  hemat: () => heuristicAgent({ kind: 'hemat', minBuy: 4e6, minBuild: 6e6, level: 'biasa', lend: 10, keep: true }),
  acak: () => heuristicAgent({ kind: 'acak', minBuy: 5e5, minBuild: 1e6, level: 'random', buyProb: 0.6 }),
  bot: () => botAgent({ label: 'bot-lawan' }),
  normal: () => botAgent({ mode: 'normal', label: 'normal' }),
};

export { DIFF_KEY };
