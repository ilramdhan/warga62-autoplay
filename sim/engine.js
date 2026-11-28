/**
 * Simulator Warga +62: port aturan game (bundle publik mainwarga62.id, 28 Nov 2026) untuk menguji strategi bot.
 * Data papan/kartu/tingkat = sim/data/*.json, diambil apa adanya dari game. Alur giliran mengikuti mesin game:
 * pre_roll → kocok → jalan/gaji → petak → kartu kembar → Gali Lubang → bangun → giliran berikut.
 *
 * ponytail: tanpa tukar tanah & minta/kirim uang antar-pemain yang dimulai lawan (bot tidak memakainya kecuali
 * pengumpan grind, yang didukung lewat aksi `send`). Tambah kalau strategi mulai memakai dagang.
 */
import { readFileSync } from 'node:fs';

const load = (f) => JSON.parse(readFileSync(new URL(`./data/${f}`, import.meta.url), 'utf8'));
export const RULES = load('rules.json');
export const CARDS = load('cards.json').cards;

const TILES = RULES.tiles;
const TR = RULES.tile_rules;
const MAX_RENT = RULES.crisis.max_rent_multiplier;
const PROVINCES = new Map(RULES.provinces.map((p) => [p.id, p]));
export const BOARD = TILES.length;
export const CITY_TILES = TILES.map((t, i) => (t.kind === 'city' ? i : -1)).filter((i) => i >= 0);
const PROV_TILES = new Map();
const CITY_INDEX = new Map();
for (const i of CITY_TILES) {
  const t = TILES[i];
  CITY_INDEX.set(t.city, i);
  PROV_TILES.set(t.province, [...(PROV_TILES.get(t.province) ?? []), i]);
}
const PROVINCE_IDS = [...PROV_TILES.keys()];
const JAIL = TILES.findIndex((t) => t.kind === 'jail');
const CARD = new Map(CARDS.map((c) => [c.id, c]));
const deckOf = (d) => CARDS.filter((c) => c.deck === d).map((c) => c.id);
/** Peluang dadu kembar per zona power bar (game: ol). */
export const DOUBLE_P = { cupu: 1 / 12, biasa: 1 / 6, perfect: 1 / 3 };
const STATE = 'state';
const BANK = 'bank';
const LEVELS = ['perfect', 'biasa', 'cupu'];

/** RNG game (yd): deterministik per seed. */
export function createRng(seed) {
  let t = seed >>> 0;
  const next = () => {
    t = (t + 1831565813) >>> 0;
    let e = t;
    e = Math.imul(e ^ (e >>> 15), e | 1);
    e ^= e + Math.imul(e ^ (e >>> 7), e | 61);
    return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
  };
  const int = (a, b) => a + Math.floor(next() * (b - a + 1));
  const shuffle = (arr) => {
    const x = [...arr];
    for (let i = x.length - 1; i > 0; i--) {
      const j = int(0, i);
      [x[i], x[j]] = [x[j], x[i]];
    }
    return x;
  };
  return { next, int, shuffle };
}

/** Dua dadu menurut zona (game: sl). Biasa = dadu murni; zona lain memaksa peluang kembar DOUBLE_P. */
export function rollDice(rng, level = 'biasa') {
  const a = rng.int(1, 6);
  if (level === 'biasa' || !DOUBLE_P[level]) return [a, rng.int(1, 6)];
  if (rng.next() < DOUBLE_P[level]) return [a, a];
  const r = rng.int(1, 5);
  return [a, r >= a ? r + 1 : r];
}

/** Lemparan satu dadu (game: cl): Perfect & Pengacara masing-masing menambah satu dadu, ambil terbaik. */
export function rollSingle(rng, { level = 'biasa', lawyer = false, prefer = 'high' } = {}) {
  const n = 1 + (lawyer ? 1 : 0) + (level === 'perfect' ? 1 : 0);
  const v = Array.from({ length: n }, () => rng.int(1, 6));
  return prefer === 'high' ? Math.max(...v) : Math.min(...v);
}

const pickRow = (effect, v) => {
  for (const [range, row] of Object.entries(effect.table)) {
    const [lo, hi = lo] = range.split('-').map(Number);
    if (v >= lo && v <= hi) return row;
  }
  throw new Error(`dice_table tanpa baris untuk ${v}`);
};
const stealsTile = (e) =>
  e.type === 'seize_property'
    ? e.mode === 'steal_chosen'
    : e.type === 'dice_table'
      ? Object.values(e.table).some(stealsTile)
      : e.type === 'sequence'
        ? e.effects.some(stealsTile)
        : e.type === 'choice'
          ? e.options.some(stealsTile)
          : e.type === 'conditional'
            ? stealsTile(e.then) || stealsTile(e.else)
            : false;

const fmtNum = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
export const rupiah = (v) =>
  v >= 1e6 ? `Rp${fmtNum.format(v / 1e6)} jt` : v >= 1e3 ? `Rp${fmtNum.format(v / 1e3)} rb` : `Rp${v}`;
function optionLabel(o) {
  if (o.type === 'pay') return `Bayar ${rupiah(o.amount)}`;
  if (o.type === 'skip_turn') return `Lewati ${o.turns} giliran`;
  if (o.type === 'seize_property') return 'Serahkan kota termurah ke Negara';
  return o.type;
}

const newStats = () => ({
  decisions: 0,
  errors: 0,
  invalid: {},
  buys: 0,
  buyOffers: 0,
  takeovers: 0,
  takeoverOffers: 0,
  upgrades: 0,
  rentPaid: 0,
  rentGot: 0,
  toState: 0,
  pinjol: 0,
  loans: 0,
  loansGiven: 0,
  defaults: 0,
  jail: 0,
  bails: 0,
  mortgages: 0,
  sells: 0,
  keepUsed: 0,
  rolls: { perfect: 0, biasa: 0, cupu: 0 },
  doubles: { perfect: 0, biasa: 0, cupu: 0 },
  single: {},
});

export class Game {
  /**
   * @param {{seed:number, players:{id:string}[], settings?:object, agents:Record<string,object>, maxTurns?:number,
   *   track?:boolean}} opts agents[id].decide(game, id, method, arg) mengembalikan keputusan (bentuk = Policy bot).
   */
  constructor({ seed, players, settings = {}, agents, maxTurns = 6000, track = false }) {
    if (players.length < 2 || players.length > 8) throw new Error('Jumlah pemain harus 2–8');
    this.rng = createRng(seed);
    const st = {
      startingCash: 1e7,
      mode: 'survival',
      maxRounds: 15,
      difficulty: 'medium',
      ...settings,
    };
    this.diff = RULES.difficulty[st.difficulty];
    if (!this.diff) throw new Error(`Tingkat tidak dikenal: ${st.difficulty}`);
    const order = this.rng.shuffle(players.map((p) => p.id));
    this.s = {
      phase: 'pre_roll',
      round: 1,
      turnOrder: order,
      currentPlayer: order[0],
      settings: st,
      players: Object.fromEntries(
        players.map((p) => [
          p.id,
          {
            id: p.id,
            name: p.name ?? p.id,
            cash: st.startingCash,
            position: 0,
            salary: this.diff.salary,
            passStartCount: 0,
            jailTurns: null,
            skipTurns: 0,
            keepCards: [],
            pinjolTaken: 0,
            loanTaken: 0,
            bankrupt: false,
            bankruptRound: null,
          },
        ]),
      ),
      properties: Object.fromEntries(CITY_TILES.map((i) => [i, { owner: null, level: 0, mortgaged: false }])),
      tileOverrides: {},
      decks: { takdir: this.rng.shuffle(deckOf('takdir')), musibah: this.rng.shuffle(deckOf('musibah')) },
      discard: { takdir: [], musibah: [] },
      doublesTakdir: false,
      upgradesDue: 0,
      rules: { rentMultiplier: this.diff.rent_multiplier, pinjolDisabled: false, provinceFees: {} },
      crisisActive: false,
      crisisRound: null,
      stateTreasury: 0,
      loans: [],
      nextLoanId: 1,
      bankruptOrder: [],
      ranking: [],
      pending: null,
    };
    this.agents = agents;
    this.stats = Object.fromEntries(players.map((p) => [p.id, newStats()]));
    this.maxTurns = maxTurns;
    this.turns = 0;
    this.track = track;
    this.visits = track ? new Array(BOARD).fill(0) : null;
    this.arrival = undefined;
    this.insured = undefined;
  }

  // ---------- akses ----------
  cur() {
    return this.s.players[this.s.currentPlayer];
  }
  active() {
    return this.s.turnOrder.map((id) => this.s.players[id]).filter((p) => !p.bankrupt);
  }
  others(p) {
    return this.active().filter((o) => o.id !== p.id);
  }
  prov(t) {
    return PROVINCES.get(TILES[t].province);
  }
  kindAt(t) {
    return this.s.tileOverrides[t] ?? TILES[t].kind;
  }
  tilesOf(pid, provId) {
    return (provId ? PROV_TILES.get(provId) : CITY_TILES).filter((t) => this.s.properties[t]?.owner === pid);
  }
  ownsProvince(pid, provId) {
    return pid !== null && PROV_TILES.get(provId).every((t) => this.s.properties[t]?.owner === pid);
  }
  ownsAnyProvince(pid) {
    return PROVINCE_IDS.some((p) => this.ownsProvince(pid, p));
  }
  fee(x) {
    return Math.round(x * this.diff.fee_multiplier);
  }
  rent(t) {
    const pr = this.s.properties[t];
    const pv = this.prov(t);
    let r = pv.rent[pr.level];
    if (pr.level === 0 && this.ownsProvince(pr.owner, pv.id)) r *= 2;
    return Math.round(r * this.s.rules.rentMultiplier);
  }
  takeoverPrice(t) {
    const pv = this.prov(t);
    return Math.round(this.diff.takeover_multiplier * (pv.price + this.s.properties[t].level * pv.upgrade_cost));
  }
  canTakeover(pid, t) {
    const pr = this.s.properties[t];
    if (!pr?.owner || pr.owner === pid || !this.s.players[pr.owner]) return false;
    return !pr.mortgaged && pr.level < 3 && !this.ownsProvince(pr.owner, this.prov(t).id);
  }
  upgradable(pid, free = false) {
    const cash = this.s.players[pid].cash;
    return CITY_TILES.filter((t) => {
      const pr = this.s.properties[t];
      return pr?.owner === pid && pr.level < 3 && !pr.mortgaged && (free || this.prov(t).upgrade_cost <= cash);
    });
  }
  redeemPrice(t) {
    return Math.floor((this.prov(t).price * this.diff.redeem_percent) / 100);
  }
  mortgageValue(t) {
    return Math.floor((this.prov(t).price * this.diff.mortgage_percent) / 100);
  }
  refund(t) {
    return Math.floor((this.prov(t).upgrade_cost * this.diff.building_refund_percent) / 100);
  }
  pinjolAvailable(p) {
    const pj = this.diff.pinjol;
    return pj !== null && p.pinjolTaken < pj.uses && !this.s.rules.pinjolDisabled;
  }
  netWorth(pid) {
    const s = this.s;
    let n = s.players[pid].cash;
    for (const t of CITY_TILES) {
      const pr = s.properties[t];
      if (pr?.owner !== pid) continue;
      const pv = this.prov(t);
      n += pr.mortgaged ? pv.price - this.redeemPrice(t) : pv.price;
      n += pr.level * pv.upgrade_cost;
    }
    for (const l of s.loans) {
      if (l.borrower === pid) n -= l.owed;
      if (l.lender === pid) n += l.owed;
    }
    return n;
  }

  /** Bentuk state yang dibaca bot dari game (lihat src/core/state/view.js). */
  gameObject() {
    const s = this.s;
    return {
      phase: s.phase,
      round: s.round,
      settings: s.settings,
      players: s.players,
      properties: s.properties,
      rules: {
        rentMultiplier: s.rules.rentMultiplier,
        provinceLandingFee: s.rules.provinceFees,
        disablePinjol: s.rules.pinjolDisabled,
      },
      crisisActive: s.crisisActive,
      stateTreasury: s.stateTreasury,
      loans: s.loans,
      pending: s.pending,
      currentPlayer: s.currentPlayer,
    };
  }

  // ---------- keputusan ----------
  ask(pid, method, arg, fallback) {
    const st = this.stats[pid];
    st.decisions++;
    try {
      const v = this.agents[pid].decide(this, pid, method, arg);
      return v === undefined ? fallback : v;
    } catch {
      st.errors++;
      return fallback;
    }
  }
  invalid(pid, what) {
    const inv = this.stats[pid].invalid;
    inv[what] = (inv[what] ?? 0) + 1;
  }

  // ---------- uang ----------
  /** Y: pindah uang. from/to = id pemain, 'state' (Kas Negara) atau 'bank'. */
  pay(from, to, amount, reason) {
    const s = this.s;
    if (s.players[from]) s.players[from].cash -= amount;
    if (to === STATE) s.stateTreasury += amount;
    else if (s.players[to]) s.players[to].cash += amount;
    if (reason === 'rent') {
      if (this.stats[from]) this.stats[from].rentPaid += amount;
      if (this.stats[to]) this.stats[to].rentGot += amount;
    }
    if (to === STATE && this.stats[from]) this.stats[from].toState += amount;
  }
  /** Tu: tagihan dari kartu/petak (asuransi & Kenalan Jukir bisa membatalkan). */
  charge(p, to, amount, reason) {
    if (amount <= 0 || to === p.id) return;
    if (this.insured === p.id) return;
    if ((reason === 'pungli' || reason === 'parking') && this.useAuto(p, 'kenalan-jukir')) return;
    this.pay(p.id, to, amount, reason);
  }
  hasKeep(p, id) {
    return p.keepCards.includes(id);
  }
  consume(p, id) {
    p.keepCards.splice(p.keepCards.indexOf(id), 1);
    this.stats[p.id].keepUsed++;
  }
  /** dl: kartu Simpanan yang otomatis terpakai bila dipegang (Voucher Tol, Numpang Dulu, Surat RT, Kenalan Jukir). */
  useAuto(p, id) {
    if (!this.hasKeep(p, id)) return false;
    this.consume(p, id);
    return true;
  }

  // ---------- alur ----------
  play() {
    while (this.s.phase !== 'game_over') {
      if (++this.turns > this.maxTurns) {
        this.timeout = true;
        this.gameOver();
        break;
      }
      this.turn();
    }
    return this.result();
  }

  turn() {
    const s = this.s;
    const p = this.cur();
    s.phase = 'pre_roll';
    s.pending = null;
    s.doublesTakdir = false;
    s.upgradesDue = 0;
    for (const l of s.loans.filter((x) => x.borrower === p.id)) {
      if (l.turnsLeft > 0) l.turnsLeft--;
      else this.defaultLoan(p, l);
    }
    if (p.cash < 0) {
      this.debt(p);
      if (p.bankrupt) {
        if (s.phase !== 'game_over') this.next();
        return;
      }
    }
    this.preRoll(p);
    this.roll(p);
    this.endTurn(p);
  }

  preRoll(p) {
    const s = this.s;
    s.phase = 'pre_roll';
    if (p.jailTurns !== null && this.hasKeep(p, 'orang-dalam')) {
      if (this.ask(p.id, 'useKeepCard', { cardId: 'orang-dalam', situation: { kind: 'jail' } }, false)) {
        this.consume(p, 'orang-dalam');
        p.jailTurns = null;
      }
    }
    const actions = this.ask(p.id, 'preRoll', undefined, []);
    for (const a of Array.isArray(actions) ? actions : []) this.preRollAction(p, a);
  }

  preRollAction(p, a) {
    const s = this.s;
    const own = (t) => s.properties[t]?.owner === p.id;
    switch (a?.type) {
      case 'payBail': {
        const bail = this.diff.jail_bail;
        if (p.jailTurns === null || p.cash < bail) return this.invalid(p.id, 'payBail');
        this.pay(p.id, STATE, bail, 'bail');
        p.jailTurns = null;
        this.stats[p.id].bails++;
        return;
      }
      case 'redeem': {
        if (!own(a.tile) || !s.properties[a.tile].mortgaged) return this.invalid(p.id, 'redeem');
        const c = this.redeemPrice(a.tile);
        if (p.cash < c) return this.invalid(p.id, 'redeem');
        this.pay(p.id, BANK, c, 'redeem');
        s.properties[a.tile].mortgaged = false;
        return;
      }
      case 'mortgage': {
        const pr = s.properties[a.tile];
        if (!own(a.tile) || pr.level > 0 || pr.mortgaged) return this.invalid(p.id, 'mortgage');
        pr.mortgaged = true;
        this.pay(BANK, p.id, this.mortgageValue(a.tile), 'mortgage');
        this.stats[p.id].mortgages++;
        return;
      }
      case 'repay': {
        const mine = s.loans.filter((l) => l.borrower === p.id);
        if (!mine.length) return this.invalid(p.id, 'repay');
        for (const l of mine) {
          const amt = Math.min(l.owed, Math.max(0, p.cash));
          if (amt <= 0) break;
          this.pay(p.id, l.lender === 'pinjol' ? BANK : l.lender, amt, 'repay');
          l.owed -= amt;
          if (l.owed === 0) s.loans = s.loans.filter((x) => x !== l);
        }
        return;
      }
      case 'send': {
        const to = this.active().find((o) => o.id === a.to || o.name === a.to);
        const amt = a.amount;
        if (!to || to.id === p.id || !Number.isInteger(amt) || amt <= 0 || amt > p.cash) {
          return this.invalid(p.id, 'send');
        }
        this.pay(p.id, to.id, amt, 'gift');
        return;
      }
      default:
        this.invalid(p.id, `preRoll:${a?.type}`);
    }
  }

  rollLevel(p) {
    const lv = this.ask(p.id, 'rollTarget', undefined, 'perfect');
    return LEVELS.includes(lv) ? lv : 'perfect';
  }

  roll(p) {
    const s = this.s;
    s.phase = 'pre_roll';
    const level = this.rollLevel(p);
    const st = this.stats[p.id];
    let dice = rollDice(this.rng, level);
    st.rolls[level]++;
    if (dice[0] === dice[1]) st.doubles[level]++;
    if (this.hasKeep(p, 'joki-dadu')) {
      s.phase = 'awaiting_keep';
      const j = this.ask(p.id, 'jokiDadu', { dice: [...dice] }, null);
      if (j && (j.dieIndex === 0 || j.dieIndex === 1) && Number.isInteger(j.value) && j.value >= 1 && j.value <= 6) {
        this.consume(p, 'joki-dadu');
        dice = [...dice];
        dice[j.dieIndex] = j.value;
      }
    }
    if (p.jailTurns !== null) {
      if (dice[0] !== dice[1]) {
        p.jailTurns += 1;
        if (p.jailTurns < TR.jail.max_turns) return;
        this.pay(p.id, STATE, this.diff.jail_bail, 'bail');
        st.bails++;
      }
      p.jailTurns = null;
    } else s.doublesTakdir = dice[0] === dice[1];
    this.move(p, dice[0] + dice[1]);
  }

  move(p, n) {
    const passed = p.position + n >= BOARD;
    p.position = (p.position + n) % BOARD;
    this.arrive(p, { salary: passed });
  }

  arrive(p, { salary }) {
    if (salary || p.position === 0) {
      this.paySalary(p);
      this.s.upgradesDue++;
    }
    this.land(p);
  }

  paySalary(p) {
    const s = this.s;
    p.cash += p.salary;
    const max = Math.max(...Object.values(s.players).map((x) => x.passStartCount));
    p.passStartCount += 1;
    if (s.crisisActive && p.passStartCount > max) this.escalate(1 + this.diff.crisis_rent_escalation_percent / 100);
    this.checkCrisis();
  }

  escalate(mult) {
    this.s.rules.rentMultiplier = Math.min(MAX_RENT, this.s.rules.rentMultiplier * mult);
  }

  checkCrisis() {
    const s = this.s;
    if (s.crisisActive) return;
    if (this.active().every((x) => x.passStartCount >= this.diff.crisis_after_passes)) {
      s.crisisActive = true;
      s.crisisRound = s.round;
      s.decks.musibah = this.rng.shuffle([...s.decks.musibah, ...deckOf('krisis')]);
    }
  }

  land(p) {
    const s = this.s;
    const t = p.position;
    if (this.visits) this.visits[t]++;
    const kind = this.kindAt(t);
    if (kind === 'takdir' || kind === 'musibah') {
      if (kind === 'takdir') s.doublesTakdir = false;
      return this.draw(p, kind);
    }
    if (kind === 'city') {
      const pr = s.properties[t];
      if (pr.owner === null) {
        const price = this.prov(t).price;
        if (p.cash >= price || (this.hasKeep(p, 'flash-sale') && p.cash >= Math.floor(price / 2))) {
          this.offerBuy(p, t, price);
        }
        return;
      }
      if (pr.owner !== p.id) {
        const pungli = s.rules.provinceFees[TILES[t].province];
        if (pungli) this.charge(p, STATE, pungli, 'pungli');
        if (!pr.mortgaged && !this.useAuto(p, 'numpang-dulu')) {
          const owner = s.players[pr.owner];
          this.pay(p.id, owner?.jailTurns == null ? pr.owner : STATE, this.rent(t), 'rent');
        }
        if (this.canTakeover(p.id, t)) {
          const price = this.takeoverPrice(t);
          if (p.cash >= price) this.offerTakeover(p, t, price, pr.owner);
        }
      }
      return;
    }
    this.special(p, kind);
  }

  offerBuy(p, t, price) {
    const s = this.s;
    s.phase = 'awaiting_buy';
    s.pending = { kind: 'buy', tile: t, price };
    const st = this.stats[p.id];
    st.buyOffers++;
    const half = Math.floor(price / 2);
    let bought = false;
    if (this.hasKeep(p, 'flash-sale') && p.cash >= half) {
      if (this.ask(p.id, 'useKeepCard', { cardId: 'flash-sale', situation: 'buy' }, false)) {
        this.consume(p, 'flash-sale');
        this.pay(p.id, BANK, half, 'buy');
        bought = true;
      }
    }
    if (!bought && p.cash >= price && this.ask(p.id, 'shouldBuy', { tile: t, price }, true)) {
      this.pay(p.id, BANK, price, 'buy');
      bought = true;
    }
    if (bought) {
      s.properties[t].owner = p.id;
      st.buys++;
    }
    s.pending = null;
  }

  offerTakeover(p, t, price, ownerId) {
    const s = this.s;
    s.phase = 'awaiting_takeover';
    s.pending = { kind: 'takeover', tile: t, price, owner: ownerId };
    this.stats[p.id].takeoverOffers++;
    if (this.ask(p.id, 'shouldTakeover', { tile: t, price, ownerId }, false)) {
      this.pay(p.id, ownerId, price, 'takeover');
      s.properties[t].owner = p.id;
      this.stats[p.id].takeovers++;
    }
    s.pending = null;
  }

  special(p, kind) {
    const s = this.s;
    switch (kind) {
      case 'tax': {
        const n = this.tilesOf(p.id).length;
        const per = s.crisisActive ? TR.tax.crisis_per_property : TR.tax.per_property;
        this.pay(p.id, STATE, this.fee(n > 0 ? n * per : TR.tax.no_property), 'tax');
        return;
      }
      case 'toll': {
        if (!this.useAuto(p, 'voucher-tol')) {
          this.pay(p.id, STATE, this.fee(s.crisisActive ? TR.toll.crisis_fee : TR.toll.fee), 'toll');
        }
        const options = [];
        for (let r = 1; r < BOARD; r++) {
          const i = (p.position + r) % BOARD;
          if (this.kindAt(i) === 'toll') options.push(i);
        }
        if (!options.length) return;
        s.phase = 'awaiting_toll';
        s.pending = { kind: 'toll', options };
        let dest = this.ask(p.id, 'chooseToll', options, options[0]);
        if (!options.includes(dest)) {
          this.invalid(p.id, 'chooseToll');
          dest = options[0];
        }
        p.position = dest;
        s.pending = null;
        return;
      }
      case 'parking':
        if (!this.ownsAnyProvince(p.id)) this.charge(p, STATE, this.fee(TR.parking.fee), 'parking');
        return;
      case 'raid':
      case 'court':
        if (kind === 'raid' && this.useAuto(p, 'surat-rt')) return;
        return this.tileDice(p, kind);
      default:
    }
  }

  /** Fl: efek Razia/Pengadilan dengan denda Razia dikali tingkat dan sitaan Pengadilan = court_seize_percent. */
  tileEffect(kind) {
    const map = (r) => {
      switch (r.type) {
        case 'pay':
          return kind === 'raid' && r.to === STATE ? { ...r, amount: this.fee(r.amount) } : r;
        case 'pay_percent':
          return kind === 'court' ? { ...r, percent: this.diff.court_seize_percent } : r;
        case 'sequence':
          return { ...r, effects: r.effects.map(map) };
        case 'dice_table':
          return { ...r, table: Object.fromEntries(Object.entries(r.table).map(([k, v]) => [k, map(v)])) };
        default:
          return r;
      }
    };
    return map(TR[kind].effect);
  }

  tileDice(p, kind) {
    const s = this.s;
    s.phase = 'awaiting_dice';
    s.pending = { kind: 'dice', source: kind };
    const effect = this.tileEffect(kind);
    let lawyer = false;
    if (kind === 'court') {
      if (
        this.hasKeep(p, 'orang-dalam') &&
        this.ask(p.id, 'useKeepCard', { cardId: 'orang-dalam', situation: 'court' }, false)
      ) {
        this.consume(p, 'orang-dalam');
        s.pending = null;
        return;
      }
      if (
        this.hasKeep(p, 'pengacara') &&
        this.ask(p.id, 'useKeepCard', { cardId: 'pengacara', situation: 'court' }, false)
      ) {
        this.consume(p, 'pengacara');
        lawyer = true;
      }
    }
    const level = this.rollLevel(p);
    const v = rollSingle(this.rng, { level, lawyer, prefer: effect.prefer ?? 'high' });
    this.recordSingle(p, `${kind}:${level}${lawyer ? '+pengacara' : ''}`, v);
    s.pending = null;
    this.exec(p, pickRow(effect, v), 'fine');
  }

  recordSingle(p, key, v) {
    const h = (this.stats[p.id].single[key] ??= [0, 0, 0, 0, 0, 0]);
    h[v - 1]++;
  }

  jail(p) {
    p.position = JAIL;
    p.jailTurns = 0;
    this.stats[p.id].jail++;
  }

  // ---------- kartu ----------
  draw(p, deck, doubles = false) {
    const s = this.s;
    if (!s.decks[deck].length) {
      s.decks[deck] = this.rng.shuffle(s.discard[deck]);
      s.discard[deck] = [];
    }
    const id = s.decks[deck].shift();
    s.discard[deck].push(id);
    const card = CARD.get(id);
    if (card.tags?.includes('razia') && this.useAuto(p, 'surat-rt')) return this.afterCard(p);
    const opts = [];
    if (card.deck !== 'simpanan' && card.tone === 'buruk' && this.hasKeep(p, 'restu-ibu')) opts.push('restu-ibu');
    if (deck === 'musibah' && this.hasKeep(p, 'asuransi')) opts.push('asuransi');
    let used = null;
    if (opts.length) {
      s.phase = 'awaiting_keep';
      s.pending = { kind: 'keep', window: 'after_draw', cardId: id, options: opts, doubles };
      for (const k of opts) {
        if (this.ask(p.id, 'useKeepCard', { cardId: k, situation: 'prompt' }, true)) {
          used = k;
          break;
        }
      }
      s.pending = null;
    }
    if (used) this.consume(p, used);
    if (used === 'restu-ibu') return this.afterCard(p);
    return this.resolveCard(p, card, {}, used === 'asuransi');
  }

  /** Q/Ql: selesai kartu; kalau kartu memindahkan bidak, proses petak tujuan (dan gaji). */
  afterCard(p) {
    const a = this.arrival;
    this.arrival = undefined;
    if (a && !p.bankrupt) this.arrive(p, a);
  }

  targetType(card) {
    return card.deck === 'simpanan' ? 'self' : card.target;
  }

  resolveCard(p, card, target, insured) {
    const s = this.s;
    const eff = card.effect;
    if (this.targetType(card) === 'choose' && target.tile === undefined && target.playerId === undefined) {
      s.phase = 'awaiting_pick';
      if (stealsTile(eff)) {
        const opts = CITY_TILES.filter((t) => {
          const pr = s.properties[t];
          return pr?.owner && s.players[pr.owner] && pr.owner !== p.id && pr.level === 0;
        });
        if (!opts.length) return this.afterCard(p);
        s.pending = { kind: 'card', cardId: card.id, step: 'pick_tile', options: opts, skippable: false };
        let t = this.ask(p.id, 'chooseTile', { purpose: 'pick_tile', candidates: opts }, opts[0]);
        if (!opts.includes(t)) {
          this.invalid(p.id, 'chooseTile');
          t = opts[0];
        }
        return this.resolveCard(p, card, { tile: t }, insured);
      }
      const opts = this.others(p).map((o) => o.id);
      if (!opts.length) return this.afterCard(p);
      s.pending = { kind: 'card', cardId: card.id, step: 'pick_player', options: opts };
      let pid = this.ask(p.id, 'choosePlayer', { purpose: 'pick_player', candidates: opts }, opts[0]);
      if (!opts.includes(pid)) {
        this.invalid(p.id, 'choosePlayer');
        pid = opts[0];
      }
      return this.resolveCard(p, card, { playerId: pid }, insured);
    }
    switch (eff.type) {
      case 'dice_table':
      case 'pay_per_pip': {
        s.phase = 'awaiting_dice';
        s.pending = { kind: 'card', cardId: card.id, step: 'dice' };
        const level = this.rollLevel(p);
        const prefer = eff.type === 'pay_per_pip' ? 'low' : (eff.prefer ?? 'high');
        const v = rollSingle(this.rng, { level, prefer });
        this.recordSingle(p, `card-${prefer}:${level}`, v);
        s.pending = null;
        if (eff.type === 'pay_per_pip') {
          this.insured = insured ? p.id : undefined;
          this.charge(p, STATE, v * eff.amount, this.label(card));
          this.insured = undefined;
        } else this.applyCard(p, card, pickRow(eff, v), target, insured);
        return this.afterCard(p);
      }
      case 'choice': {
        s.phase = 'awaiting_choice';
        s.pending = { kind: 'card', cardId: card.id, step: 'choice', options: eff.options.length };
        const labels = eff.options.map(optionLabel);
        let i = this.ask(p.id, 'chooseOption', { cardId: card.id, options: labels }, 0);
        if (!Number.isInteger(i) || !eff.options[i]) {
          this.invalid(p.id, 'chooseOption');
          i = 0;
        }
        if (eff.options[i].type === 'seize_property' && this.tilesOf(p.id).length === 0) {
          this.invalid(p.id, 'chooseOption:seize-tanpa-kota');
          i = eff.options.findIndex((o) => o.type !== 'seize_property');
        }
        s.pending = null;
        this.applyCard(p, card, eff.options[i], target, insured);
        return this.afterCard(p);
      }
      case 'free_upgrade': {
        const opts = this.upgradable(p.id, true);
        if (!opts.length) return this.afterCard(p);
        s.phase = 'awaiting_pick';
        s.pending = { kind: 'card', cardId: card.id, step: 'pick_tile', options: opts, skippable: false };
        let t = this.ask(p.id, 'chooseTile', { purpose: 'pick_tile', candidates: opts }, opts[0]);
        if (!opts.includes(t)) {
          this.invalid(p.id, 'chooseTile');
          t = opts[0];
        }
        s.properties[t].level = Math.min(3, s.properties[t].level + eff.levels);
        s.pending = null;
        return this.afterCard(p);
      }
      case 'buy_any_unowned': {
        const price = (t) => Math.floor((this.prov(t).price * (100 - eff.discount_percent)) / 100);
        const opts = CITY_TILES.filter((t) => s.properties[t]?.owner === null && price(t) <= p.cash);
        if (!opts.length) return this.afterCard(p);
        s.phase = 'awaiting_pick';
        s.pending = { kind: 'card', cardId: card.id, step: 'pick_tile', options: opts, skippable: true };
        const t = this.ask(p.id, 'chooseTile', { purpose: 'pick_tile', candidates: opts }, null);
        if (t !== null && opts.includes(t)) {
          this.pay(p.id, BANK, price(t), 'buy');
          s.properties[t].owner = p.id;
          this.stats[p.id].buys++;
        } else if (t !== null) this.invalid(p.id, 'chooseTile');
        s.pending = null;
        return this.afterCard(p);
      }
      default:
        this.applyCard(p, card, eff, target, insured);
        return this.afterCard(p);
    }
  }

  label(card) {
    return card.tags?.includes('pungli') ? 'pungli' : 'card';
  }

  applyCard(p, card, eff, target, insured) {
    const lbl = this.label(card);
    this.insured = insured ? p.id : undefined;
    if (this.targetType(card) === 'all' && eff.type !== 'rule_change' && eff.type !== 'convert_tile') {
      for (const q of this.active()) this.exec(q, eff, lbl, target);
    } else this.exec(p, eff, lbl, target);
    this.insured = undefined;
  }

  resolveTo(p, to) {
    if (to === 'richest' || to === 'poorest') {
      const sign = to === 'richest' ? 1 : -1;
      return this.others(p).reduce((a, b) => (sign * (b.cash - a.cash) > 0 ? b : a)).id;
    }
    if (to.startsWith('owner_of:')) {
      const owner = this.s.properties[CITY_INDEX.get(to.slice(9))]?.owner;
      return owner && this.s.players[owner] ? owner : STATE;
    }
    return STATE;
  }

  condition(p, c) {
    if ('owns_province' in c) return this.ownsProvince(p.id, c.owns_province);
    if ('owns_city' in c) return this.s.properties[CITY_INDEX.get(c.owns_city)]?.owner === p.id;
    return this.tilesOf(p.id, c.has_building_in_province).some((t) => this.s.properties[t].level > 0);
  }

  /** Eu: jalankan satu efek ke pemain p. */
  exec(p, e, lbl, target = {}) {
    const s = this.s;
    const c = (to, amt) => this.charge(p, to, amt, lbl);
    switch (e.type) {
      case 'none':
        return;
      case 'gain':
        return this.pay(BANK, p.id, e.amount, 'reward');
      case 'pay':
        return c(this.resolveTo(p, e.to), e.amount);
      case 'pay_percent':
        return c(STATE, Math.floor((Math.max(0, p.cash) * e.percent) / 100));
      case 'pay_per_property':
        return c(STATE, this.tilesOf(p.id).length * e.amount);
      case 'pay_per_building':
        return c(STATE, this.tilesOf(p.id, e.province).reduce((n, t) => n + s.properties[t].level, 0) * e.amount);
      case 'pay_per_empty_property':
        return c(STATE, this.tilesOf(p.id).filter((t) => s.properties[t].level === 0).length * e.amount);
      case 'collect_from_each':
        for (const o of this.others(p)) this.charge(o, p.id, e.amount, lbl);
        return;
      case 'pay_to_each':
        for (const o of this.others(p)) c(o.id, e.amount);
        return;
      case 'salary_change':
        p.salary = Math.max(0, p.salary + e.amount);
        return;
      case 'skip_turn':
        p.skipTurns += e.turns;
        return;
      case 'go_jail':
        return this.jail(e.who === 'self' ? p : s.players[target.playerId]);
      case 'move_to':
        if (p.jailTurns !== null) return;
        p.position = e.tile;
        this.arrival = { salary: e.collect_salary };
        return;
      case 'move_steps': {
        if (p.jailTurns !== null) return;
        const salary = e.steps > 0 && p.position + e.steps >= BOARD;
        p.position = (((p.position + e.steps) % BOARD) + BOARD) % BOARD;
        this.arrival = { salary };
        return;
      }
      case 'give_keep_card':
        if (p.keepCards.length < 3) p.keepCards.push(e.card);
        return;
      case 'seize_property':
        if (e.mode === 'steal_chosen') {
          s.properties[target.tile].owner = p.id;
          return;
        } else {
          const own = this.tilesOf(p.id);
          if (!own.length) return;
          const t = own.reduce((a, b) => (this.prov(b).price < this.prov(a).price ? b : a));
          s.properties[t].owner = STATE;
          const comp = Math.floor((this.prov(t).price * (e.compensation_percent ?? 0)) / 100);
          if (comp > 0) this.pay(BANK, p.id, comp, 'reward');
          return;
        }
      case 'downgrade_building': {
        const list = this.tilesOf(p.id, e.province).filter((t) => s.properties[t].level > 0);
        if (!list.length) return;
        const t =
          e.which === 'random'
            ? list[this.rng.int(0, list.length - 1)]
            : list.reduce((a, b) => (s.properties[b].level > s.properties[a].level ? b : a));
        s.properties[t].level = Math.max(0, s.properties[t].level - e.levels);
        return;
      }
      case 'rule_change':
        if (e.rule === 'rent_multiplier') return this.escalate(Number(e.value));
        if (e.rule === 'disable_pinjol') s.rules.pinjolDisabled = true;
        else s.rules.provinceFees[e.province] = Number(e.value);
        return;
      case 'convert_tile': {
        const free = CITY_TILES.filter((t) => s.properties[t]?.owner === null);
        if (!free.length) return;
        const t = free.reduce((a, b) => (this.prov(b).price < this.prov(a).price ? b : a));
        delete s.properties[t];
        s.tileOverrides[t] = 'toll';
        return;
      }
      case 'conditional':
        return this.exec(p, this.condition(p, e.if) ? e.then : e.else, lbl, target);
      case 'sequence':
        for (const x of e.effects) this.exec(p, x, lbl, target);
        return;
      default:
        throw new Error(`Efek ${e.type} tidak bisa dijalankan langsung`);
    }
  }

  // ---------- akhir giliran ----------
  /** Z: kartu Takdir dari kembar → Gali Lubang → tawaran bangun → giliran berikut. */
  endTurn(p) {
    const s = this.s;
    for (let guard = 0; guard < 50; guard++) {
      if (s.phase === 'game_over') return;
      if (p.bankrupt) return this.next();
      if (s.doublesTakdir) {
        s.doublesTakdir = false;
        if (p.jailTurns === null) {
          this.draw(p, 'takdir', true);
          continue;
        }
      }
      if (p.cash < 0) {
        s.upgradesDue = 0;
        this.debt(p);
        continue;
      }
      this.offerUpgrades(p);
      return this.next();
    }
    this.next();
  }

  offerUpgrades(p) {
    const s = this.s;
    while (s.upgradesDue > 0) {
      s.upgradesDue--;
      const cands = this.upgradable(p.id);
      if (!cands.length) continue;
      s.phase = 'awaiting_upgrade';
      s.pending = { kind: 'upgrade', tiles: cands };
      let pick = this.ask(p.id, 'chooseUpgrades', cands, []);
      const total = Array.isArray(pick) ? pick.reduce((n, t) => n + (this.prov(t)?.upgrade_cost ?? 0), 0) : 0;
      if (
        !Array.isArray(pick) ||
        new Set(pick).size !== pick.length ||
        pick.some((t) => !cands.includes(t)) ||
        total > p.cash
      ) {
        this.invalid(p.id, 'chooseUpgrades');
        pick = [];
      }
      for (const t of pick) {
        s.properties[t].level += 1;
        this.pay(p.id, BANK, this.prov(t).upgrade_cost, 'upgrade');
        this.stats[p.id].upgrades++;
      }
      s.pending = null;
    }
  }

  next() {
    const s = this.s;
    let i = s.turnOrder.indexOf(s.currentPlayer);
    for (let guard = 0; guard < 1000; guard++) {
      i = (i + 1) % s.turnOrder.length;
      if (i === 0) {
        s.round += 1;
        if (s.settings.mode === 'rounds' && s.round > s.settings.maxRounds) return this.gameOver();
      }
      const q = s.players[s.turnOrder[i]];
      if (q.bankrupt) continue;
      if (q.skipTurns > 0) {
        q.skipTurns--;
        continue;
      }
      break;
    }
    s.currentPlayer = s.turnOrder[i];
  }

  // ---------- utang ----------
  /** Ku/qu: Gali Lubang sampai kas ≥ 0 atau bangkrut. Urutan wajib game: jual/gadai dulu, baru pinjam. */
  debt(p) {
    const s = this.s;
    let loanTried = false;
    for (let guard = 0; p.cash < 0 && guard < 200; guard++) {
      s.phase = 'debt';
      s.pending = { kind: 'debt', loanTried };
      const own = this.tilesOf(p.id);
      const canSell = own.filter((t) => s.properties[t].level > 0);
      const canMortgage = own.filter((t) => s.properties[t].level === 0 && !s.properties[t].mortgaged);
      const canLoan = p.loanTaken < 1 && !loanTried && this.others(p).some((o) => o.cash > 0);
      const canPinjol = this.pinjolAvailable(p);
      const mode = canSell.length || canMortgage.length ? 'liquidate' : canLoan || canPinjol ? 'borrow' : 'bankrupt';
      if (mode === 'bankrupt') return this.bankrupt(p);
      const step = this.ask(
        p.id,
        'debtStep',
        { owe: -p.cash, canSell, canMortgage, canLoan, canPinjol, triedLoan: loanTried, pinjolSeen: true },
        null,
      );
      if (mode === 'liquidate') {
        if (step?.type === 'sell' && canSell.includes(step.tile)) this.sell(p, step.tile);
        else if (step?.type === 'mortgage' && canMortgage.includes(step.tile)) this.mortgage(p, step.tile);
        else {
          this.invalid(p.id, `debt:${step?.type ?? 'kosong'}-saat-wajib-jual/gadai`);
          if (canSell.length) this.sell(p, canSell[0]);
          else this.mortgage(p, canMortgage[0]);
        }
        continue;
      }
      if (step?.type === 'pinjol' && canPinjol) this.takePinjol(p);
      else if (step?.type === 'requestLoan' && canLoan) {
        this.requestLoan(p);
        loanTried = true;
      } else if (step?.type === 'bankrupt') return this.bankrupt(p);
      else if (step?.type === 'decline') loanTried = true;
      else {
        this.invalid(p.id, `debt:${step?.type ?? 'kosong'}`);
        if (canPinjol) this.takePinjol(p);
        else loanTried = true;
      }
    }
    s.pending = null;
    if (p.cash < 0 && !p.bankrupt) this.bankrupt(p);
    s.phase = 'pre_roll';
  }

  sell(p, t) {
    this.s.properties[t].level -= 1;
    this.pay(BANK, p.id, this.refund(t), 'sell');
    this.stats[p.id].sells++;
  }
  mortgage(p, t) {
    this.s.properties[t].mortgaged = true;
    this.pay(BANK, p.id, this.mortgageValue(t), 'mortgage');
    this.stats[p.id].mortgages++;
  }
  takePinjol(p) {
    const pj = this.diff.pinjol;
    const amount = Math.min(pj.max, -p.cash);
    p.pinjolTaken += 1;
    this.addLoan(p, 'pinjol', amount, Math.round(amount * (1 + pj.interest_percent / 100)), pj.turns);
    this.stats[p.id].pinjol++;
  }
  addLoan(p, lender, amount, owed, turns) {
    const s = this.s;
    s.loans.push({
      id: s.nextLoanId++,
      borrower: p.id,
      lender,
      owed,
      turnsLeft: turns,
      kind: lender === 'pinjol' ? 'pinjol' : 'player',
    });
    this.pay(lender === 'pinjol' ? BANK : lender, p.id, amount, 'loan');
  }
  requestLoan(p) {
    const s = this.s;
    const amount = -p.cash;
    const lenders = this.others(p).filter((o) => o.cash >= amount);
    if (!lenders.length) return this.invalid(p.id, 'requestLoan:tak-ada-yang-mampu');
    s.phase = 'awaiting_loan';
    const offers = [];
    for (const o of lenders) {
      const pct = this.ask(o.id, 'lendOffer', { borrowerId: p.id, amount }, null);
      if (Number.isInteger(pct) && pct >= 0 && pct <= 100) offers.push({ lender: o.id, interestPercent: pct });
    }
    s.pending = { kind: 'loan', amount, offers };
    if (!offers.length) return;
    const choice = this.ask(p.id, 'acceptLoan', { offers, canPinjol: this.pinjolAvailable(p), owe: amount }, null);
    const offer = offers.find((o) => o.lender === choice);
    if (!offer) return;
    p.loanTaken += 1;
    this.addLoan(p, offer.lender, amount, Math.round(amount * (1 + offer.interestPercent / 100)), this.diff.loan_turns);
    this.stats[p.id].loans++;
    this.stats[offer.lender].loansGiven++;
  }

  /** fd: utang jatuh tempo tidak lunas. Pinjol = semua tanah disita Negara; pemain = tagih kas → bangunan → tanah. */
  defaultLoan(p, l) {
    const s = this.s;
    s.loans = s.loans.filter((x) => x !== l);
    this.stats[p.id].defaults++;
    if (l.lender === 'pinjol') {
      for (const t of this.tilesOf(p.id)) Object.assign(s.properties[t], { owner: STATE, mortgaged: false });
      return;
    }
    let owed = l.owed;
    const cash = Math.min(Math.max(0, p.cash), owed);
    if (cash > 0) {
      this.pay(p.id, l.lender, cash, 'collect');
      owed -= cash;
    }
    for (const t of this.tilesOf(p.id).filter((x) => s.properties[x].level > 0)) {
      const pr = s.properties[t];
      while (owed > 0 && pr.level > 0) {
        pr.level -= 1;
        const r = this.refund(t);
        const take = Math.min(r, owed);
        this.pay(BANK, l.lender, take, 'collect');
        if (r > take) this.pay(BANK, p.id, r - take, 'sell');
        owed -= take;
      }
    }
    for (const t of this.tilesOf(p.id).sort((a, b) => this.prov(a).price - this.prov(b).price)) {
      if (owed <= 0) break;
      s.properties[t].owner = l.lender;
      owed -= this.prov(t).price;
    }
  }

  bankrupt(p) {
    const s = this.s;
    p.bankrupt = true;
    p.bankruptRound = s.round;
    s.bankruptOrder.push(p.id);
    for (const t of this.tilesOf(p.id)) Object.assign(s.properties[t], { owner: STATE, mortgaged: false });
    p.keepCards = [];
    if (p.cash < 0) this.pay(BANK, p.id, -p.cash, 'write_off');
    s.loans = s.loans.filter((l) => l.borrower !== p.id && l.lender !== p.id);
    s.pending = null;
    if (this.active().length <= 1) this.gameOver();
    else this.checkCrisis();
  }

  gameOver() {
    const s = this.s;
    const alive = this.active().map((p) => p.id);
    if (s.settings.mode === 'rounds' || this.timeout) alive.sort((a, b) => this.netWorth(b) - this.netWorth(a));
    s.ranking = [...alive, ...[...s.bankruptOrder].reverse()];
    let r = 0;
    while (r < alive.length && this.netWorth(alive[r]) > s.stateTreasury) r++;
    s.stateRank = r + 1;
    s.phase = 'game_over';
    s.pending = null;
  }

  result() {
    const s = this.s;
    const players = {};
    s.ranking.forEach((id, idx) => {
      const p = s.players[id];
      players[id] = {
        place: idx + 1,
        rank: idx + 1 < s.stateRank ? idx + 1 : idx + 2,
        beatState: idx + 1 < s.stateRank,
        bankrupt: p.bankrupt,
        bankruptRound: p.bankruptRound,
        netWorth: p.bankrupt ? 0 : this.netWorth(id),
        stats: this.stats[id],
      };
    });
    return {
      rounds: Math.min(s.round, s.settings.mode === 'rounds' ? s.settings.maxRounds : s.round),
      crisis: s.crisisActive,
      crisisRound: s.crisisRound,
      treasury: s.stateTreasury,
      stateRank: s.stateRank,
      rentMultiplier: s.rules.rentMultiplier,
      timeout: Boolean(this.timeout),
      players,
      visits: this.visits,
    };
  }
}
