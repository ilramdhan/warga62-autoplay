import { test } from 'node:test';
import assert from 'node:assert/strict';
import upgrade from '../src/core/handlers/upgrade.js';
import { climb, isChecked, isDisabled, matchLabel, norm } from '../src/core/dom/query.js';

globalThis.document ??= { body: {}, activeElement: null };

/** Node DOM palsu minimal: tag, teks, anak, parentElement, querySelector(All) untuk tombol & checkbox. */
function el(tag, text = '', children = [], extra = {}) {
  const n = { tag, children, parentElement: null, disabled: false, checked: false, ...extra };
  for (const c of children) c.parentElement = n;
  Object.defineProperty(n, 'textContent', {
    configurable: true,
    get: () => (typeof text === 'function' ? text() : text) + children.map((c) => c.textContent).join(' '),
  });
  const all = () => children.flatMap((c) => [c, ...c.querySelectorAll('*')]);
  const isCb = (x) => x.tag === 'input';
  n.querySelectorAll = (sel) => all().filter((x) => (sel === '*' ? true : sel.includes('checkbox') ? isCb(x) : false));
  n.querySelector = (sel) => n.querySelectorAll(sel)[0] ?? null;
  n.closest = (sel) => {
    for (let p = n; p; p = p.parentElement) if (sel === 'label' && p.tag === 'label') return p;
    return null;
  };
  n.getAttribute = () => null;
  return n;
}

test('upgrade: checkbox di luar baris tombol tetap terbaca, policy ditanya, Bangun diklik', async () => {
  // Struktur sesuai bundle game: ul>li>label(checkbox + kota), lalu div baris tombol terpisah.
  const cb = el('input', '', [], { click: () => (cb.checked = !cb.checked) });
  const label = el('label', '', [cb, el('span', 'Banda Aceh · Tanah → Rumah Rp250 rb')]);
  let clickedBuild = 0;
  const no = el('button', 'Tidak bangun');
  const build = el('button', () => (cb.checked ? 'Bangun Rp250 rb' : 'Pilih kota'), [], {
    click: () => clickedBuild++,
  });
  Object.defineProperty(build, 'disabled', { get: () => !cb.checked });
  const row = el('div', '', [no, build]);
  el('div', '', [el('ul', '', [el('li', '', [label])]), el('p', 'Kasmu sekarang Rp3 jt'), row]);

  const btns = [no, build];
  const asked = [];
  const out = [];
  const ctx = {
    memo: {},
    now: () => 1e9,
    view: {},
    cfg: { timing: { buildDelayPerTileMs: 0 } },
    policy: { chooseUpgrades: (_v, tiles) => (asked.push(tiles), tiles) },
    log: { info: (m) => out.push(m), warn: () => {}, error: () => {} },
    act: { click: (b) => (b.click?.(), true), sleep: async () => {} },
    dom: {
      climb,
      isChecked,
      isDisabled,
      findButton: (m, _r, o = {}) =>
        btns.find((b) => (o.enabledOnly === false || !b.disabled) && matchLabel(m, norm(b.textContent), b)) ?? null,
    },
  };
  await upgrade.run(ctx, no);
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0], [1]);
  assert.equal(clickedBuild, 1);
  assert.deepEqual(out, ['Bangun 1 kota.']);
});
