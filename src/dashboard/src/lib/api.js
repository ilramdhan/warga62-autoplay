// Akses API runner + format angka. Semua GET tanpa token; POST membawa token per-run (ditanam server di <meta>).
import { useEffect, useRef, useState } from 'react';
import { formatRupiah } from '@core/dom/money.js';

const meta = typeof document !== 'undefined' ? document.querySelector('meta[name="w62-token"]') : null;
export const TOKEN = meta?.content ?? '';

export async function getJson(path) {
  const r = await fetch(path, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

/** POST JSON. Mengembalikan { ok, status, data } (data = JSON bila ada, selain itu teks). Tidak melempar. */
export async function post(path, body) {
  try {
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'x-w62-token': TOKEN, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: 'Runner tidak terjangkau.' };
  }
}

export const control = (target, cmd) => post(`/api/control/${encodeURIComponent(target)}/${cmd}`);

/**
 * Polling satu endpoint. `ms` = jeda; berhenti saat tab tersembunyi (hemat CPU runner), langsung muat saat kembali.
 * @returns {{ data: any, error: boolean, since: number, reload: () => void }}
 */
export function usePoll(path, ms, enabled = true) {
  const [state, setState] = useState({ data: null, error: false, since: 0 });
  const tick = useRef(() => {});
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    let timer = 0;
    const run = async () => {
      clearTimeout(timer);
      try {
        const data = await getJson(path);
        if (alive) setState({ data, error: false, since: 0 });
      } catch {
        if (alive) setState((s) => ({ ...s, error: true, since: s.since || Date.now() }));
      }
      if (alive && !document.hidden) timer = setTimeout(run, typeof ms === 'function' ? ms() : ms);
    };
    tick.current = run;
    const onVis = () => !document.hidden && run();
    document.addEventListener('visibilitychange', onVis);
    run();
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [path, ms, enabled]);
  return { ...state, reload: () => tick.current() };
}

export const rp = (v) => (typeof v === 'number' && Number.isFinite(v) ? formatRupiah(v) : '–');
export const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
export const dec = (x, d = 1) => (x == null ? '–' : x.toFixed(d).replace('.', ','));
export const hhmm = (ts) =>
  new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
export const ago = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} dtk lalu`;
  if (s < 3600) return `${Math.round(s / 60)} mnt lalu`;
  return `${Math.round(s / 3600)} jam lalu`;
};
export const duration = (ms) => {
  if (ms == null) return '–';
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} mnt` : m % 60 ? `${Math.floor(m / 60)} j ${m % 60} mnt` : `${m / 60} j`;
};
export const shortDay = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
