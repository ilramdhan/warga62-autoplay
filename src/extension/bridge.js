// Content script (ISOLATED world): jembatan chrome.storage <-> halaman (bot.js di MAIN world).
// Pesan dari halaman bisa dikirim skrip mana pun di MAIN world: event disaring dulu (sanitizeBotEvent)
// sebelum ditulis ke chrome.storage.
import { BOT_SOURCE, HOST_SOURCE, sanitizeBotEvent } from '../core/protocol.js';
import { normalizeConfig } from '../core/config.js';
import { accountPatch, planGame } from '../core/host-plan.js';

const KEYS = {
  config: 'w62.config',
  status: 'w62.status',
  logs: 'w62.logs',
  command: 'w62.command',
  // Rencana game ini (mode achieve / Kejar kalahkan Negara) dan profil terakhir akun browser ini.
  plan: 'w62.plan',
  profile: 'w62.profile',
};
const MAX_LOGS = 500;

function toPage(payload) {
  window.postMessage({ source: HOST_SOURCE, ...payload }, location.origin);
}

/** Fase game terakhir dari status bot (untuk menunda rencana baru sampai game selesai). */
let lastPhase = { phase: null, at: 0 };
const inGame = () =>
  Date.now() - lastPhase.at < 60000 && Boolean(lastPhase.phase) && !['game_over', 'lobby'].includes(lastPhase.phase);

/** Config tersimpan + rencana game ini (achievePlan / beatNegara) untuk akun browser ini. */
async function sendConfig() {
  try {
    const r = await chrome.storage.local.get([KEYS.config, KEYS.plan]);
    const cfg = r[KEYS.config];
    if (!cfg) return;
    const plan = r[KEYS.plan] ?? null;
    toPage({ type: 'config', config: { ...cfg, ...accountPatch(plan, cfg.myName, cfg.mode, cfg.role === 'host') } });
  } catch (_e) {}
}

/**
 * Rencana game berikutnya (dipanggil saat game_over & saat setelan target berubah). Satu browser = satu akun:
 * rencana pencapaian memakai profil akun ini bila ia akun target (support memakai rencana tanpa progres).
 * ponytail: tiap browser merencanakan sendiri; flag main/support bisa berbeda antar browser bila progres beda.
 * Upgrade: runner (satu rencana untuk semua akun).
 */
async function planNext() {
  try {
    const r = await chrome.storage.local.get([KEYS.config, KEYS.plan, KEYS.profile]);
    const cfg = normalizeConfig(r[KEYS.config] || {});
    const prev = r[KEYS.plan] ?? null;
    const own = cfg.achieveRole === 'main' ? (r[KEYS.profile] ?? null) : null;
    const gameIndex = Number.isInteger(prev?.gameIndex) ? prev.gameIndex + 1 : 0;
    const plan = planGame({ cfg, profile: own, gameIndex, prevRoom: prev?.achievePlan?.room ?? null });
    await chrome.storage.local.set({ [KEYS.plan]: { ...plan, at: Date.now() } });
  } catch (_e) {}
}

async function setStatus(value) {
  try {
    await chrome.storage.session.set({ [KEYS.status]: value });
  } catch (_e) {
    try {
      await chrome.storage.local.set({ [KEYS.status]: value });
    } catch (_e2) {}
  }
}

let logQueue = [];
let flushing = false;
async function flushLogs() {
  if (flushing) return;
  flushing = true;
  try {
    while (logQueue.length) {
      const batch = logQueue;
      logQueue = [];
      const r = await chrome.storage.local.get(KEYS.logs);
      const cur = Array.isArray(r[KEYS.logs]) ? r[KEYS.logs] : [];
      await chrome.storage.local.set({ [KEYS.logs]: cur.concat(batch).slice(-MAX_LOGS) });
    }
  } catch (_e) {
  } finally {
    flushing = false;
  }
}

window.addEventListener('message', (ev) => {
  if (ev.source !== window || ev.origin !== location.origin) return;
  const d = ev.data;
  if (!d || typeof d !== 'object' || d.source !== BOT_SOURCE) return;
  // Bot dimuat setelah bridge (document_idle): saat minta config / siap, kirim ulang.
  if (d.type === 'request-config' || d.type === 'ready') {
    sendConfig();
    return;
  }
  if (d.type !== 'event') return;
  const e = sanitizeBotEvent(d.event);
  if (!e) return;
  if (e.type === 'status') {
    lastPhase = { phase: e.phase ?? null, at: Date.now() };
    setStatus({ ...e, receivedAt: Date.now(), url: location.pathname });
  } else {
    if (e.type === 'profile') chrome.storage.local.set({ [KEYS.profile]: e }).catch(() => {});
    if (e.type === 'game_over') planNext();
    if (logQueue.length >= MAX_LOGS) logQueue.shift();
    logQueue.push(e);
    flushLogs();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[KEYS.plan]) sendConfig();
  if (changes[KEYS.config]) {
    const before = changes[KEYS.config].oldValue ?? {};
    const after = changes[KEYS.config].newValue ?? {};
    const keys = ['mode', 'achieveTarget', 'beatNegaraAccount', 'beatNegaraChance', 'myName'];
    // Target / Kejar Negara diganti: rencana baru. Saat game berjalan ditunda sampai game_over (planNext di sana).
    if (keys.some((k) => before[k] !== after[k]) && !inGame()) planNext();
    else sendConfig();
  }
  if (changes[KEYS.command] && changes[KEYS.command].newValue) {
    const c = changes[KEYS.command].newValue;
    if (['start', 'stop', 'reset'].includes(c.command)) toPage({ type: 'command', command: c.command });
  }
});

// Kirim config saat dimuat, lalu ulangi sebentar karena bot.js baru siap setelah document_idle.
sendConfig();
document.addEventListener('DOMContentLoaded', sendConfig);
window.addEventListener('load', sendConfig);
setTimeout(sendConfig, 1500);
setTimeout(sendConfig, 4000);
