/**
 * buildTable(game, view) -> snapshot meja yang ringkas untuk dashboard runner (read-only, murni).
 * `game` sudah melewati sanitizeGame (tanpa seed/rng); di sini hanya field yang terlihat pemain biasa yang
 * disalin. Field yang belum diverifikasi di game asli (dadu, afk/auto, log) diisi null/kosong bila tidak ada.
 */
import { KEEP_CARDS } from '../data/cards.js';

const str = (v, max = 80) => (v == null ? null : String(v).slice(0, max));
const bool = (v) => (typeof v === 'boolean' ? v : null);

/** Teks pendek dari entri log/event game (bentuk belum diverifikasi: string atau objek {text|msg|message}). */
function eventText(e) {
  if (typeof e === 'string') return str(e, 160);
  if (!e || typeof e !== 'object') return null;
  return str(e.text ?? e.msg ?? e.message ?? e.title ?? e.label ?? e.kind ?? e.type, 160);
}

function cardName(c) {
  const id = typeof c === 'string' ? c : (c?.id ?? c?.cardId);
  return str(KEEP_CARDS[id]?.name ?? c?.name ?? c?.title ?? id, 40);
}

/**
 * @param {object|null} game state dari readGame() (sudah disanitasi)
 * @param {object|null} view hasil buildView(game, …)
 * @returns {object|null}
 */
export function buildTable(game, view) {
  try {
    if (!game || !view) return null;
    const settings = view.settings ?? {};
    const pending = game.pending && typeof game.pending === 'object' ? game.pending : null;
    const rawLog = [game.log, game.events, game.history, game.feed].find(Array.isArray) ?? [];
    return {
      round: view.round,
      maxRounds: view.maxRounds,
      roundsLeft: Number.isFinite(view.roundsLeft) ? view.roundsLeft : null,
      gameMode: view.gameMode,
      difficulty: view.difficultyKey,
      crisis: view.crisis,
      rentMultiplier: view.rentMultiplier,
      feeMultiplier: view.feeMultiplier,
      tempo: str(settings.tempo ?? settings.speed),
      phase: str(view.phase, 40),
      currentPlayer: str(game.currentPlayer),
      turnOrder: Array.isArray(game.turnOrder) ? game.turnOrder.slice(0, 8).map((x) => str(x)) : [],
      dice: view.turn?.dice ?? null,
      treasury: view.treasury,
      pending: pending
        ? {
            kind: str(pending.kind ?? pending.type ?? pending.step, 40),
            tile: Number.isInteger(pending.tile) ? pending.tile : null,
            price: typeof pending.price === 'number' ? pending.price : null,
            card: pending.card ? cardName(pending.card) : null,
          }
        : null,
      players: view.allPlayers.slice(0, 8).map((p) => ({
        id: p.id,
        name: str(p.name, 40),
        cash: p.cash,
        netWorth: Math.round(view.netWorth(p.id)),
        debt: Math.round(view.debtOf(p.id)),
        receivables: Math.round(view.receivablesOf(p.id)),
        position: p.position,
        inJail: p.inJail,
        skipTurns: p.skipTurns,
        bankrupt: p.bankrupt,
        afk: bool(p.afk ?? p.isAfk),
        auto: bool(p.auto ?? p.autopilot ?? p.autoPlay),
        connected: bool(p.connected),
        keepCards: p.keepCards.slice(0, 5).map(cardName).filter(Boolean),
        tiles: view.tilesOf(p.id).length,
      })),
      // [index, owner, level, mortgaged] hanya petak yang dimiliki (hemat payload).
      tiles: view.properties.flatMap((t, i) => (t.owner ? [[i, t.owner, t.level, t.mortgaged]] : [])),
      loans: view.loans.slice(0, 20).map((l) => ({
        borrower: l.borrower,
        lender: l.lender,
        owed: Math.round(l.owed),
        turnsLeft: l.turnsLeft ?? null,
        kind: str(l.kind, 20),
      })),
      events: rawLog.slice(-15).map(eventText).filter(Boolean),
    };
  } catch {
    return null;
  }
}
