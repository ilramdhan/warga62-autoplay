/**
 * buildTable(game, view) -> snapshot meja yang ringkas untuk dashboard runner (read-only, murni).
 * `game` sudah melewati sanitizeGame (tanpa seed/rng); di sini hanya field yang terlihat pemain biasa yang
 * disalin. Field yang belum diverifikasi di game asli (dadu, afk/auto, log) diisi null/kosong bila tidak ada.
 */
import { KEEP_CARDS } from '../data/cards.js';

const lc = (s) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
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
 * @param {{ lobby?: object|null, accounts?: string[] }} [extra] props `lobby` (hanya di ruang tunggu/layar akhir) dan
 *   nick yang dikenal (untuk daftar pemain asing)
 * @returns {object|null}
 */
export function buildTable(game, view, extra = {}) {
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
        // Nilai aset (harga tanah + bangunan) dan provinsi lengkap: dihitung dari papan yang terlihat semua pemain.
        assetValue: Math.round(view.tilesOf(p.id).reduce((sum, i) => sum + view.tileValue(i), 0)),
        provinces: view.completeProvinces(p.id),
        passStart: p.passStartCount,
        pinjolUsed: p.pinjolTaken,
        salary: finite(p.salary),
        tax: view.fees.tax(p.id),
      })),
      fees: {
        toll: view.fees.toll,
        parking: view.fees.parking,
        raidFine: view.fees.raidFine,
        courtFine: view.fees.courtFine,
        courtWin: view.fees.courtWin,
        bail: view.fees.bail,
      },
      salaryThisTurn: view.turn?.salary ?? null,
      room: {
        map: str(settings.map, 40),
        awards: bool(settings.awards),
        startingCash: view.startingCash,
        maxPlayers: finite(settings.maxPlayers),
        visibility: str(settings.visibility ?? settings.access, 20),
      },
      lobby: lobbySummary(extra.lobby),
      foreign: Array.isArray(extra.accounts)
        ? view.allPlayers
            .map((p) => p.name)
            .filter((n) => n && !extra.accounts.some((a) => lc(a) === lc(n)))
            .slice(0, 8)
        : [],
      standings: view.phase === 'game_over' ? standingsOf(game, view) : null,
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

/** Ringkasan ruang tunggu dari props `lobby` (pemain, terhubung/AFK, pemilik room). null bila tak terbaca. */
function lobbySummary(lobby) {
  if (!Array.isArray(lobby?.players)) return null;
  const players = lobby.players
    .filter((p) => p && typeof p === 'object')
    .slice(0, 8)
    .map((p) => ({
      name: str(p.name, 40),
      connected: bool(p.connected),
      afk: bool(p.afk),
      host: p.id != null && p.id === lobby.hostId,
    }));
  return {
    players,
    connected: players.filter((p) => p.connected === true).length,
    afk: players.filter((p) => p.afk === true).length,
    host: players.find((p) => p.host)?.name ?? null,
  };
}

/** Peringkat akhir: game.ranking bila ada, selain itu urut kekayaan bersih (bangkrut di bawah). */
function standingsOf(game, view) {
  const raw = Array.isArray(game.ranking) ? game.ranking : null;
  const ids = raw
    ? raw.map((r) => String(r && typeof r === 'object' ? r.id : r))
    : view.allPlayers
        .slice()
        .sort((a, b) => Number(a.bankrupt) - Number(b.bankrupt) || view.netWorth(b.id) - view.netWorth(a.id))
        .map((p) => p.id);
  return ids.slice(0, 9).map((id, i) => {
    const p = view.player(id);
    const named = raw?.[i] && typeof raw[i] === 'object' ? raw[i].name : null;
    return {
      rank: i + 1,
      id,
      name: str(p?.name ?? named ?? id, 40),
      netWorth: p ? Math.round(view.netWorth(p.id)) : null,
      bankrupt: p ? p.bankrupt : null,
    };
  });
}
