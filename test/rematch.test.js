import { test } from 'node:test';
import assert from 'node:assert/strict';
import endgame, { rematchPlan } from '../src/core/handlers/endgame.js';
import lobbyStart from '../src/core/handlers/lobby-start.js';
import { inviteRetryDelay } from '../src/core/handlers/lobby-invite.js';
import { findLobbyFiber, sanitizeGame } from '../src/core/state/reader.js';
import { matchLabel, norm } from '../src/core/dom/query.js';
import { normalizeConfig } from '../src/core/config.js';

globalThis.document ??= { body: {}, activeElement: null };

const btn = (label) => ({ textContent: label, disabled: false, clicks: 0 });
const dom = (list) => {
  const find = (m) => list.filter((b) => matchLabel(m, norm(b.textContent), b));
  return {
    norm,
    labelOf: (b) => norm(b.textContent),
    isDisabled: (b) => !!b.disabled,
    findButton: (m) => find(m)[0] ?? null,
    findButtons: (m) => find(m),
    findLeaf: () => null,
    inLobby: () => true,
  };
};
const logs = () => {
  const out = [];
  return { out, info: (m) => out.push(m), warn: (m) => out.push(m), error: (m) => out.push(m), debug: () => {} };
};
const act = { pause: async () => {}, click: (b) => (b.clicks++, true), sleep: async () => {}, goHome: () => true };
const ROSTER = ['H', 'B', 'C'];

function endCtx({ role = 'host', players = ROSTER, now = 100000, memo = {}, minStart = 2 } = {}) {
  const again = btn('Main lagi');
  const out = btn('Keluar');
  return {
    cfg: normalizeConfig({
      myName: 'H',
      hostName: 'H',
      winnerName: 'B',
      role,
      autoStart: true,
      accounts: ROSTER,
      roster: ROSTER,
      room: { recreateChance: 0 },
      timing: { minStartPlayers: minStart },
    }),
    game: { phase: 'game_over', players: [] },
    lobby: players && { players: players.map((name) => ({ name, connected: true })) },
    dom: dom([again, out]),
    act,
    log: logs(),
    now,
    memo,
    again,
    out,
  };
}

test('endgame host: semua siap -> tunggu jeda singkat, lalu Main lagi', async () => {
  const ctx = endCtx({ memo: { rematchPlan: { delay: 7000, recreate: false } } });
  assert.equal(await endgame.run(ctx), false, 'jeda acak agar guest selesai Lewati/Lanjut');
  ctx.now += 6999;
  assert.equal(await endgame.run(ctx), false);
  ctx.now += 1;
  assert.equal(await endgame.run(ctx), true);
  assert.equal(ctx.again.clicks, 1);
});

test('endgame host: guest AFK tidak dihitung siap', async () => {
  const ctx = endCtx({ memo: { allReadyAt: 0 } });
  ctx.lobby.players[1].afk = true;
  assert.equal(await endgame.run(ctx), false);
  assert.equal(ctx.again.clicks, 0);
});

test('endgame host 8 akun arena, minStart 8: satu hilang lewat tenggat -> Keluar (room baru)', async () => {
  const roster = ['H', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'];
  const ctx = endCtx({ players: roster.slice(0, 7), now: 10 ** 6, memo: { againSince: 0 } });
  ctx.cfg = normalizeConfig({
    myName: 'H',
    hostName: 'H',
    role: 'host',
    mode: 'arena',
    autoStart: true,
    accounts: roster,
    roster,
    room: { maxPlayers: 8, recreateChance: 0 },
    timing: { minStartPlayers: 8 },
  });
  assert.equal(await endgame.run(ctx), true);
  assert.equal(ctx.again.clicks, 0);
  assert.equal(ctx.out.clicks, 1);
  assert.match(ctx.log.out.join('\n'), /7\/8.*G7/);
  const full = endCtx({ players: roster, memo: { allReadyAt: 0 } });
  full.cfg = ctx.cfg;
  assert.equal(await endgame.run(full), true);
  assert.equal(full.again.clicks, 1);
});

test('endgame host: ada yang hilang sebelum tenggat -> menunggu', async () => {
  const ctx = endCtx({ players: ['H', 'B'] });
  assert.equal(await endgame.run(ctx), false);
  assert.equal(ctx.again.clicks + ctx.out.clicks, 0);
});

test('endgame host: terputus dihitung hilang; lewat tenggat di bawah minStart -> Keluar', async () => {
  const ctx = endCtx({ minStart: 3, now: 10 ** 6, memo: { againSince: 0 } });
  ctx.lobby.players[2].connected = false;
  assert.equal(await endgame.run(ctx), true);
  assert.equal(ctx.again.clicks, 0);
  assert.equal(ctx.out.clicks, 1);
});

test('endgame host: lewat tenggat, hadir >= minStart -> Main lagi', async () => {
  const ctx = endCtx({ players: ['H', 'B'], now: 10 ** 6, memo: { againSince: 0 } });
  assert.equal(await endgame.run(ctx), true);
  assert.equal(ctx.again.clicks, 1);
});

test('endgame host: lobby tak terbaca -> Keluar (fail safe)', async () => {
  const ctx = endCtx({ players: null });
  assert.equal(await endgame.run(ctx), true);
  assert.equal(ctx.out.clicks, 1);
});

test('endgame guest (walau dapat kursi host) tidak pernah klik Main lagi', async () => {
  const ctx = endCtx({ role: 'guest', now: 10 ** 6, memo: { againSince: 0 } });
  assert.equal(await endgame.run(ctx), false);
  assert.equal(ctx.again.clicks + ctx.out.clicks, 0);
});

function startCtx(now) {
  const start = btn('Mulai main');
  return {
    cfg: normalizeConfig({
      myName: 'H',
      role: 'host',
      accounts: ROSTER,
      roster: ROSTER,
      timing: { minStartPlayers: 3 },
    }),
    game: null,
    dom: dom([start]),
    act,
    log: logs(),
    now,
    memo: {
      configured: 'ok',
      accessUnsafe: false,
      lobbySince: 0,
      firstInviteAt: 0,
      __presence: { t: now, v: { present: ['B'], missing: ['C'], count: 2 } },
    },
    start,
  };
}

test('lobby-start: kurang dari minStart menunggu, lewat watchdogMs mulai dengan yang hadir', async () => {
  const early = startCtx(60000);
  assert.equal(await lobbyStart.run(early, early.start), false);
  const late = startCtx(early.cfg.timing.watchdogMs);
  assert.equal(await lobbyStart.run(late, late.start), true);
  assert.equal(late.start.clicks, 1);
  assert.match(late.log.out.join('\n'), /tanpa: C/);
});

test('readLobby: DFS fiber menemukan props lobby, seed dibuang', () => {
  const target = { memoizedProps: { lobby: { hostId: 1, seed: 9, players: [{ id: 1, name: 'H' }] } } };
  const root = { child: { memoizedProps: {}, sibling: { child: target } } };
  const f = findLobbyFiber(root);
  assert.equal(f, target);
  const l = sanitizeGame(f.memoizedProps.lobby);
  assert.equal(l.seed, undefined);
  assert.equal(l.players[0].name, 'H');
  assert.equal(findLobbyFiber(root, 2), null, 'batas node dihormati');
});

test('rematchPlan: jeda dalam rentang config, recreate mengikuti peluang', () => {
  const cfg = normalizeConfig({ room: { recreateChance: 0.3 }, timing: { rematchDelayMs: [9000, 1000] } });
  assert.deepEqual(cfg.timing.rematchDelayMs, [1000, 9000]);
  assert.deepEqual(
    rematchPlan(cfg, () => 0),
    { delay: 1000, recreate: true },
  );
  assert.deepEqual(
    rematchPlan(cfg, () => 0.5),
    { delay: 5000, recreate: false },
  );
  assert.equal(normalizeConfig({ room: { recreateChance: 5 } }).room.recreateChance, 1);
});

test('endgame host: rencana recreate -> tunggu jeda lalu Keluar walau semua hadir', async () => {
  const ctx = endCtx({ memo: { rematchPlan: { delay: 3000, recreate: true } } });
  assert.equal(await endgame.run(ctx), false);
  ctx.now += 3000;
  assert.equal(await endgame.run(ctx), true);
  assert.equal(ctx.again.clicks, 0);
  assert.equal(ctx.out.clicks, 1);
});

test('endgame host bukan pemilik room (tanpa Main lagi, "Menunggu host…") -> Keluar, room baru', async () => {
  const ctx = endCtx();
  ctx.dom = dom([ctx.out]);
  ctx.dom.findLeaf = (m) => (matchLabel(m, 'menunggu host memulai lagi…') ? {} : null);
  assert.equal(await endgame.run(ctx), true);
  assert.equal(ctx.out.clicks, 1);
});

test('endgame guest: host keluar dari room -> ikut Keluar setelah tenggang', async () => {
  const ctx = endCtx({ role: 'guest', players: ['B', 'C'] });
  ctx.cfg.myName = 'B';
  assert.equal(await endgame.run(ctx), false, 'tenggang: host bisa sedang menyambung ulang');
  ctx.now += 10000;
  assert.equal(await endgame.run(ctx), true);
  assert.equal(ctx.out.clicks, 1);
  assert.equal(ctx.again.clicks, 0);
});

test('endgame guest: host masih di room / daftar tak terbaca -> tetap menunggu', async () => {
  for (const players of [ROSTER, null]) {
    const ctx = endCtx({ role: 'guest', players });
    ctx.now += 60000;
    await endgame.run(ctx);
    ctx.now += 60000;
    assert.equal(await endgame.run(ctx), false);
    assert.equal(ctx.out.clicks, 0);
  }
});

test('inviteRetryDelay: akun belum online di awal room diundang ulang cepat, lalu kembali normal', () => {
  assert.equal(inviteRetryDelay({ offline: 7, sinceFirst: 0, retryMs: 45000 }), 5000);
  assert.equal(inviteRetryDelay({ offline: 7, sinceFirst: 60000, retryMs: 45000 }), 45000, 'akun memang offline');
  assert.equal(inviteRetryDelay({ offline: 0, sinceFirst: 0, retryMs: 45000 }), 45000);
  assert.equal(inviteRetryDelay({ offline: 1, sinceFirst: 0, retryMs: 3000 }), 3000);
});

test('endgame: kepemilikan room pindah ke guest -> host utama Keluar (via lobby.hostId), guest pemilik tak Main lagi', async () => {
  const lobby = { hostId: 2, players: ROSTER.map((name, i) => ({ id: i + 1, name, connected: true })) };
  const host = endCtx();
  host.dom = dom([host.out]);
  host.lobby = lobby;
  assert.equal(await endgame.run(host), true);
  assert.equal(host.out.clicks, 1);

  const guest = endCtx({ role: 'guest' });
  guest.cfg.myName = 'B';
  guest.lobby = lobby;
  for (let i = 0; i < 3; i++, guest.now += 60000) await endgame.run(guest);
  assert.equal(guest.again.clicks, 0, 'guest pemilik menunggu host utama, tidak Main lagi');
});
