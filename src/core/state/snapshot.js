/**
 * buildTable(game, view) -> snapshot meja yang ringkas untuk dashboard runner (read-only, murni).
 * `game` sudah melewati sanitizeGame (tanpa seed/rng); di sini hanya field yang terlihat pemain biasa yang
 * disalin. Field yang belum diverifikasi di game asli (dadu, afk/auto, log) diisi null/kosong bila tidak ada.
 */
import { KEEP_CARDS } from '../data/cards.js';
import { TILES, LEVEL_NAMES } from '../data/board.js';
import { formatRupiah as rp } from '../dom/money.js';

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
    // Props `lobby` RoomPage tetap ada selama game: sumber afk/auto/connected per pemain dan setelan room
    // (tempo, akses, kursi) yang tidak ikut di `game.settings`. Sama dengan yang dibaca UI game sendiri.
    const lobby = extra.lobby && typeof extra.lobby === 'object' ? extra.lobby : null;
    const seats = new Map((Array.isArray(lobby?.players) ? lobby.players : []).map((p) => [String(p?.id), p]));
    const roomSettings = {
      ...(lobby?.settings && typeof lobby.settings === 'object' ? lobby.settings : {}),
      ...settings,
    };
    return {
      round: view.round,
      maxRounds: view.maxRounds,
      roundsLeft: Number.isFinite(view.roundsLeft) ? view.roundsLeft : null,
      gameMode: view.gameMode,
      difficulty: view.difficultyKey,
      crisis: view.crisis,
      rentMultiplier: view.rentMultiplier,
      feeMultiplier: view.feeMultiplier,
      tempo: str(roomSettings.tempo ?? roomSettings.speed),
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
      players: view.allPlayers.slice(0, 8).map((p) => {
        const seat = seats.get(p.id);
        return {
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
          afk: bool(p.afk ?? p.isAfk ?? seat?.afk),
          auto: bool(p.auto ?? p.autopilot ?? p.autoPlay ?? seat?.auto),
          connected: bool(p.connected ?? seat?.connected),
          keepCards: p.keepCards.slice(0, 5).map(cardName).filter(Boolean),
          tiles: view.tilesOf(p.id).length,
          // Nilai aset (harga tanah + bangunan) dan provinsi lengkap: dihitung dari papan yang terlihat semua pemain.
          assetValue: Math.round(view.tilesOf(p.id).reduce((sum, i) => sum + view.tileValue(i), 0)),
          provinces: view.completeProvinces(p.id),
          passStart: p.passStartCount,
          pinjolUsed: p.pinjolTaken,
          salary: finite(p.salary),
          tax: view.fees.tax(p.id),
        };
      }),
      fees: {
        toll: view.fees.toll,
        parking: view.fees.parking,
        raidFine: view.fees.raidFine,
        courtFine: view.fees.courtFine,
        courtWin: view.fees.courtWin,
        bail: view.fees.bail,
      },
      // Gaji yang diterima pemain giliran ini bila lewat START (game: SALARY amount = player.salary).
      salaryThisTurn: finite(view.player(game.currentPlayer)?.salary),
      room: {
        map: str(settings.map, 40),
        awards: bool(settings.awards),
        startingCash: view.startingCash,
        maxPlayers: finite(roomSettings.maxPlayers),
        visibility: str(roomSettings.visibility ?? roomSettings.access, 20),
      },
      // Kartu ruang tunggu hanya di ruang tunggu / layar akhir (lobby tanpa `status` = data lama/tes).
      lobby: !lobby?.status || lobby.status === 'lobby' || view.phase === 'game_over' ? lobbySummary(lobby) : null,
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

const tileName = (i) => TILES[i]?.name ?? `petak ${i}`;

/**
 * Kejadian game yang disusun dari selisih dua snapshot meja (murni). Game tidak mengirim log kejadian lewat
 * props yang dibaca bot, jadi kejadian ditebak dari perubahan state yang terlihat semua pemain.
 * Perubahan yang terjadi di antara dua snapshot bisa tergabung (mis. beli lalu bangun = dua baris sekaligus).
 * @param {object|null} prev snapshot sebelumnya (null = awal, tidak menghasilkan kejadian)
 * @param {object|null} next snapshot baru
 * @returns {string[]}
 */
export function diffEvents(prev, next) {
  try {
    if (!prev || !next || !Array.isArray(prev.players) || !Array.isArray(next.players)) return [];
    const out = [];
    const name = (id) => (id === 'state' ? 'Negara' : (next.players.find((p) => p.id === id)?.name ?? String(id)));
    if (next.round != null && prev.round != null && next.round > prev.round) out.push(`Ronde ${next.round} dimulai.`);
    if (next.crisis && !prev.crisis) out.push('Krisis dimulai.');

    const before = new Map(prev.players.map((p) => [p.id, p]));
    for (const p of next.players) {
      const o = before.get(p.id);
      if (!o) continue;
      if (p.bankrupt && !o.bankrupt) out.push(`${p.name} bangkrut.`);
      if (p.inJail && !o.inJail) out.push(`${p.name} masuk Lapas.`);
      if (!p.inJail && o.inJail && !p.bankrupt) out.push(`${p.name} keluar Lapas.`);
      if ((p.passStart ?? 0) > (o.passStart ?? 0)) {
        out.push(`${p.name} lewat START${p.salary != null ? ` (+${rp(p.salary)})` : ''}.`);
      }
      if ((p.pinjolUsed ?? 0) > (o.pinjolUsed ?? 0)) out.push(`${p.name} ambil Pinjol.`);
      if (p.afk === true && o.afk !== true) out.push(`${p.name} AFK.`);
      if (p.auto === true && o.auto !== true) out.push(`${p.name} menyalakan Auto.`);
      if (p.connected === false && o.connected !== false) out.push(`${p.name} terputus.`);
      if (p.connected === true && o.connected === false) out.push(`${p.name} tersambung lagi.`);
    }

    const oldTiles = new Map((prev.tiles ?? []).map((t) => [t[0], t]));
    const newTiles = new Map((next.tiles ?? []).map((t) => [t[0], t]));
    for (const [i, owner, level, mortgaged] of newTiles.values()) {
      const o = oldTiles.get(i);
      if (!o) out.push(`${name(owner)} membeli ${tileName(i)}.`);
      else if (o[1] !== owner) out.push(`${name(owner)} mengambil alih ${tileName(i)} dari ${name(o[1])}.`);
      else if (level > o[2]) {
        out.push(`${name(owner)} membangun ${tileName(i)} jadi ${LEVEL_NAMES[level] ?? `level ${level}`}.`);
      } else if (level < o[2]) out.push(`${name(owner)} menjual bangunan di ${tileName(i)}.`);
      if (o && o[1] === owner && mortgaged !== o[3]) {
        out.push(`${name(owner)} ${mortgaged ? 'menggadai' : 'menebus'} ${tileName(i)}.`);
      }
    }
    for (const [i, o] of oldTiles) {
      if (!newTiles.has(i)) out.push(`${tileName(i)} milik ${name(o[1])} kembali kosong.`);
    }

    const key = (l) => `${l.borrower}>${l.lender}`;
    const oldLoans = new Set((prev.loans ?? []).map(key));
    const newLoans = new Set((next.loans ?? []).map(key));
    for (const l of next.loans ?? []) {
      if (!oldLoans.has(key(l)) && l.lender !== 'pinjol') {
        out.push(`${name(l.borrower)} meminjam dari ${name(l.lender)} (${rp(l.owed)}).`);
      }
    }
    for (const l of prev.loans ?? []) {
      if (!newLoans.has(key(l))) {
        out.push(`Pinjaman ${name(l.borrower)} ke ${l.lender === 'pinjol' ? 'Pinjol' : name(l.lender)} selesai.`);
      }
    }
    if (next.phase === 'game_over' && prev.phase !== 'game_over') out.push('Game selesai.');
    return out;
  } catch {
    return [];
  }
}
