/**
 * Baca halaman `/profil` akun sendiri (read-only): level & XP, Kerja Bakti mingguan, Buku Pencapaian, Statistik,
 * Riwayat game. Hanya teks yang juga terlihat pemain. Label & struktur DOM: docs/ui-labels.md ("Halaman profil").
 *
 * `snapshotProfile(root)` = satu-satunya bagian yang menyentuh DOM (ambil teks per elemen);
 * `parseProfile(snap)` = murni, dites dengan fixture di test/profile.test.js.
 */
import { ACHIEVEMENTS } from '../data/achievements.js';
import { parseRupiah } from '../dom/money.js';

const clean = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const key = (s) => clean(s).toLowerCase();
const T = (n) => clean(n?.textContent);
const int = (s) => {
  const m = /-?\d[\d.]*/.exec(String(s ?? ''));
  return m ? Number(m[0].replace(/\./g, '')) : null;
};

/** Riwayat yang dikirim dibatasi (game menampilkan daftar terbaru). */
export const HISTORY_MAX = 20;

const ACH_BY_NAME = new Map(ACHIEVEMENTS.map((a) => [key(a.name), a.id]));
// Rahasia yang belum terbuka hanya menampilkan `Petunjuk: …`; petunjuknya unik per pencapaian.
const ACH_BY_HINT = new Map(ACHIEVEMENTS.filter((a) => a.hint).map((a) => [key(a.hint), a.id]));
const hintId = (ps) => ACH_BY_HINT.get(key((ps ?? []).find((x) => /^petunjuk:/i.test(x))?.replace(/^petunjuk:/i, '')));

const STAT_KEYS = {
  game: 'games',
  'warga terbaik': 'juara2',
  selesai: 'finishRate',
  kabur: 'forfeits',
  bangkrut: 'bankrupt',
  'masuk lapas': 'jailed',
  'dadu kembar': 'doubles',
  'ambil alih': 'takeovers',
  'sewa diterima': 'rentReceived',
  'setor ke negara': 'paidToState',
};
const BREAKDOWN_KEYS = { 'per peta': 'perMap', 'per tingkat': 'perDifficulty' };

function bar(el) {
  const b = el.querySelector('[role="progressbar"]');
  if (!b) return null;
  const now = Number(b.getAttribute('aria-valuenow'));
  const max = Number(b.getAttribute('aria-valuemax'));
  return Number.isFinite(now) && Number.isFinite(max) ? { now, max } : null;
}

const item = (li) => ({
  p: [...li.querySelectorAll('p')].map(T),
  span: [...li.querySelectorAll('span')].map(T).filter(Boolean),
  bar: bar(li),
});

/**
 * Teks mentah halaman profil per bagian. null bila bagian level belum dirender (memuat / belum login).
 * @param {ParentNode} root
 */
export function snapshotProfile(root) {
  const q = (s) => root.querySelector(s);
  const level = q('section[aria-labelledby="level-judul"]');
  if (!level) return null;
  const weekly = q('section[aria-labelledby="kerja-bakti"]');
  const book = q('section[aria-label="Buku Pencapaian"]');
  const stats = q('section[aria-label="Statistik"]');
  const hist = q('section[aria-label="Riwayat game"]');
  return {
    level: { title: T(level.querySelector('h2')), p: [...level.querySelectorAll('p')].map(T), bar: bar(level) },
    weekly: weekly ? [...weekly.querySelectorAll('li')].map(item) : [],
    // Hanya daftar per grup (<details>); "Hampir terbuka" di atasnya adalah duplikat.
    achievements: book
      ? [...book.querySelectorAll('details')].flatMap((d) => {
          const group = T(d.querySelector('summary span'));
          return [...d.querySelectorAll('li')].map((li) => ({ group, ...item(li) }));
        })
      : [],
    stats: stats ? [...stats.querySelectorAll('dt')].map((dt) => [T(dt), T(dt.nextElementSibling)]) : [],
    breakdown: stats
      ? [...stats.querySelectorAll('h3')].map((h) => [
          T(h),
          [...(h.parentElement?.querySelectorAll('li') ?? [])].map((li) => [...li.querySelectorAll('span')].map(T)),
        ])
      : [],
    history: hist ? [...hist.querySelectorAll('li')].map(item) : [],
  };
}

function statValue(raw) {
  const s = clean(raw);
  if (/rp/i.test(s)) return parseRupiah(s);
  return int(s);
}

const xpOf = (spans) => {
  const m = spans.map((s) => /^\+(\d+) XP$/i.exec(s)).find(Boolean);
  return m ? Number(m[1]) : null;
};

/**
 * Data profil dari snapshot. Tidak pernah melempar; bagian yang tidak terbaca = null / kosong.
 * Koin/saldo akun TIDAK ada di game (tidak ada mata uang akun), jadi tidak dikembalikan.
 */
export function parseProfile(snap) {
  if (!snap || typeof snap !== 'object') return null;
  try {
    const lv = snap.level ?? {};
    const lp = lv.p ?? [];
    const into = lp.map((s) => /^(\d+)\/(\d+) XP ke level/i.exec(s)).find(Boolean);
    const total = lp.map((s) => /^Total (\d+) XP/i.exec(s)).find(Boolean);
    const out = {
      level: int(/level\s+(\d+)/i.exec(lv.title ?? '')?.[1]),
      job: lp[0]?.includes(':') ? clean(lp[0].split(':')[0]) : null,
      xp: lv.bar?.now ?? (into ? Number(into[1]) : null),
      xpNext: lv.bar?.max ?? (into ? Number(into[2]) : null),
      xpTotal: total ? Number(total[1]) : null,
    };

    out.missions = (snap.weekly ?? []).map((it) => ({
      name: it.p?.[0] ?? null,
      done: (it.p ?? []).includes('Selesai minggu ini.'),
      progress: it.bar?.now ?? null,
      total: it.bar?.max ?? null,
    }));

    out.achievements = (snap.achievements ?? []).map((it) => {
      const span = it.span ?? [];
      const secret = span.includes('Pencapaian rahasia');
      const name = secret ? null : (it.p?.[0] ?? null);
      const dicap = span.find((s) => /^dicap /i.test(s));
      return {
        id: (name ? ACH_BY_NAME.get(key(name)) : hintId(it.p)) ?? null,
        name,
        group: it.group || null,
        xp: xpOf(span),
        done: !!dicap || span.includes('SAH'),
        progress: it.bar?.now ?? null,
        total: it.bar?.max ?? null,
        date: dicap ? dicap.replace(/^dicap\s+/i, '').replace(/\.$/, '') : null,
      };
    });

    const stats = {};
    for (const [label, value] of snap.stats ?? []) {
      const k = STAT_KEYS[key(label)];
      if (k) stats[k] = statValue(value);
    }
    for (const [title, rows] of snap.breakdown ?? []) {
      const k = BREAKDOWN_KEYS[key(title)];
      if (!k) continue;
      stats[k] = {};
      for (const [name, text] of rows) {
        const m = /(\d+) game, (\d+) warga terbaik/i.exec(text ?? '');
        if (name && m) stats[k][name] = { games: Number(m[1]), juara2: Number(m[2]) };
      }
    }
    out.stats = stats;

    out.history = (snap.history ?? []).slice(0, HISTORY_MAX).map((it) => {
      const span = it.span ?? [];
      const head = span[0] ?? '';
      const meta = /^(\d+) pemain, (.+?), (.+?), (\d+) ronde, (.+)$/.exec(it.p?.[0] ?? '');
      const piala = (it.p ?? []).find((s) => /^piala:/i.test(s));
      return {
        rank: int(/^juara (\d+)/i.exec(head)?.[1]),
        forfeited: /^kabur/i.test(head),
        best: span.includes('Kalahkan Negara') ? 'negara' : span.includes('Warga terbaik') ? 'warga' : null,
        xp: xpOf(span),
        players: meta ? Number(meta[1]) : null,
        map: meta?.[2] ?? null,
        difficulty: meta?.[3] ?? null,
        rounds: meta ? Number(meta[4]) : null,
        date: meta?.[5] ?? null,
        awards: piala
          ? piala
              .replace(/^piala:\s*/i, '')
              .split(', ')
              .filter(Boolean)
          : [],
      };
    });
    return out;
  } catch {
    return null;
  }
}

/** @param {ParentNode} root */
export const readProfile = (root) => parseProfile(snapshotProfile(root));

/** Kunci stabil pencapaian (id katalog, atau nama untuk pencapaian rahasia yang sudah terbuka). */
export const achievementKey = (a) => a.id ?? a.name;

/** Pencapaian yang selesai di `profile` tapi belum ada di `prevDone` (Set kunci). */
export function newlyDone(prevDone, profile) {
  return (profile?.achievements ?? []).filter((a) => a.done && achievementKey(a) && !prevDone.has(achievementKey(a)));
}
