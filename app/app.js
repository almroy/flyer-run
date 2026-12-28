import { STAPLES, GROUPS } from './staples.js';
import { STORES, compare } from './engine.js';
const KEY = 'flyer-run', main = document.getElementById('main'), nav = document.getElementById('nav');
const money = n => '$' + n.toFixed(2);
// Everything is written with textContent, so flyer text and shared links can never inject markup.
const h = (tag, props = {}, ...kids) => {
  const [t, ...c] = tag.split('.'), e = document.createElement(t); e.className = c.join(' ');
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
};
let saved = { items: {}, custom: [], prices: {} }, data = null, error = '', tab = 'list', pick = null, when = 'today';
try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { alert('This phone would not save the change. Turn off Private Browsing and try again.'); } };
const items = () => [...STAPLES, ...saved.custom].map(i => ({ ...i, on: false, ...saved.items[i.id] }));
const set = (id, v) => { saved.items[id] = { ...saved.items[id], ...v }; save(); draw(); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sunday = () => { const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); return d; };
const nice = d => new Date(d + 'T12:00').toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' });

function encode() { return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(saved)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); }
// Keep only the fields we know, with the types we expect.
export function clean(x) {
  const num = (v, max) => Number.isFinite(+v) && +v >= 0 && +v <= max ? +v : 0, out = { items: {}, custom: [], prices: {} };
  for (const c of (x.custom || []).slice(0, 200)) if (/^c\d+$/.test(c.id)) out.custom.push({ id: c.id, name: String(c.name).slice(0, 60), unit: 'each', qty: 1, typical: 0 });
  const ids = new Set([...STAPLES, ...out.custom].map(i => i.id));
  for (const [id, v] of Object.entries(x.items || {})) if (ids.has(id)) { out.items[id] = {}; if ('on' in v) out.items[id].on = !!v.on; if ('qty' in v) out.items[id].qty = Math.max(1, Math.round(num(v.qty, 99))); }
  for (const [id, v] of Object.entries(x.prices || {})) if (ids.has(id)) { out.prices[id] = {}; for (const s in STORES) if (num(v[s], 999)) out.prices[id][s] = num(v[s], 999); }
  return out;
}
function receive() {
  const m = location.hash.match(/^#s=(.+)/); if (!m) return;
  history.replaceState(null, '', location.pathname);
  importCode(m[1]);
}
function importCode(code) {
  try {
    const raw = atob(code.replace(/^.*#s=/, '').trim().replace(/-/g, '+').replace(/_/g, '/')), x = clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0)))));
    if (confirm('Replace the list and prices on this phone with the ones you were sent?')) { saved = x; save(); draw(); }
  } catch { alert("That link is incomplete. Ask for it to be sent again."); }
}
async function share() {
  const url = `${location.origin}${location.pathname}#s=${encode()}`;
  try { if (navigator.share) await navigator.share({ title: 'Our grocery list', url }); else { await navigator.clipboard.writeText(url); alert('Link copied.'); } }
  catch (e) { if (e.name !== 'AbortError') prompt('Copy this link:', url); }
}

const why = x => x.source === 'sale' ? [x.deal.offer.member && 'members only', x.deal.swap && 'substitute', x.deal.sizeUnknown && 'size not in flyer', x.deal.offer.per && 'priced per lb', x.deal.packs > 1 && `${x.deal.packs} packs`, x.deal.offer.note].filter(Boolean).join(' · ')
  : { yours: 'your regular price', estimate: 'estimated from your other stores', placeholder: 'rough guess' }[x.source];
const pic = o => o.img && /^https?:\/\//.test(o.img) && h('img', { src: o.img.replace(/^http:/, 'https:'), alt: '', loading: 'lazy', onerror: e => e.target.remove() });

function week() {
  if (error) return [h('h1', {}, 'Flyers didn’t load'), h('p', {}, error), h('button.btn', { onclick: load }, 'Try again')];
  if (!data) return [h('p.mute', {}, 'Checking the flyers…')];
  const day = when === 'today' ? iso(new Date()) : iso(sunday()), r = compare(items(), saved.prices, data, day), [a, b] = r.stores;
  const top = [h('div.seg', { role: 'group', 'aria-label': 'Shopping day' }, [['today', 'Today'], ['sunday', `Sunday, ${sunday().toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}`]].map(([k, l]) => h('button', { 'aria-pressed': String(when === k), onclick: () => { when = k; pick = null; draw(); } }, l)))];
  if (r.missing.length) {
    top.push(h('div.warn', {}, `No flyer for ${nice(day)} yet: ${r.missing.map(s => STORES[s].name).join(', ')}. New flyers usually appear Thursday or Friday.`));
    return [h('h1', {}, 'Waiting on flyers'), ...top, h('p.mute', {}, 'I won’t pick a store until all three can be compared fairly.')];
  }
  if (!a.rows.length) return [h('h1', {}, 'Nothing to compare yet'), ...top, h('p', {}, r.unpriced.length ? `No price yet for ${r.unpriced.map(i => i.name).join(', ')}. Add one on the Prices tab.` : 'Tick what you need on the List tab, then tap Go.')];
  const gap = b.total - a.total, close = gap < 5, s = r.stores.find(x => x.id === pick) || a;
  const guess = a.rows.filter(x => x.base === 'placeholder').length, sales = s.rows.filter(x => x.source === 'sale').sort((x, y) => y.saved - x.saved), rest = s.rows.filter(x => x.source !== 'sale'), pts = s.rows.filter(x => x.points);
  const line = x => h('div.row', {}, x.deal && pic(x.deal.offer), h('div.g', {}, h('div.n', {}, x.item.name, x.item.qty > 1 && ` × ${x.item.qty}`), x.deal && h('div.mute', {}, x.deal.offer.name), h('div.mute', {}, why(x))), h('div.num', { style: 'text-align:right' }, money(x.cost), x.saved > 0 && h('div.sale', {}, `save ${money(x.saved)}`)));
  return [...top,
    h('section.hero', {}, h('div', {}, close ? 'Close call, slight edge to' : 'Best place to shop'), h('h1', {}, a.name), h('div.big.num', {}, money(a.total)), h('div', {}, a.rows.some(x => x.base !== 'yours') ? `About ${money(a.without)} without sales, so roughly ${money(a.saved)} saved.` : `${money(a.without)} without sales. You save ${money(a.saved)}.`)),
    guess > 0 && h('div.warn', {}, `I’m using rough guesses for the regular price of ${guess} of ${a.rows.length} items, so totals and savings are approximate. Fill in the Prices tab to fix that.`),
    r.unpriced.length > 0 && h('div.warn', {}, `Left out of every total (no price yet): ${r.unpriced.map(i => i.name).join(', ')}.`),
    h('h2', {}, 'Compare stores'), r.stores.map(x => h('button.store', { 'aria-pressed': String(x === s), onclick: () => { pick = x.id; draw(); } }, h('div', {}, h('b', {}, x.name), h('div.mute', {}, `${x.count('sale')} sale items, save ${money(x.saved)}`)), h('div.num', { style: 'text-align:right' }, h('b', {}, money(x.total)), x !== a && h('div.mute', {}, `+${money(x.total - a.total)}`)))),
    s.match.length > 0 && [h('h2', {}, `Ask ${s.name} to price match`), h('p.mute', {}, `Up to ${money(s.matchGain)} more off, not counted above. Must be the same brand and size, and policies vary by store${s.cap ? `; reported limit is ${s.cap} items` : ''}. Confirm at the till.`),
      s.match.map(m => h('div.row', {}, pic(m.offer), h('div.g', {}, h('div.n', {}, m.item.name), h('div.mute', {}, m.offer.name), h('div.mute', {}, `${STORES[m.store].name} flyer, until ${nice(m.offer.to)}`)), h('div.num', { style: 'text-align:right' }, money(m.cost), h('div.sale', {}, `${m.sure ? '' : 'about '}${money(m.gain)} off`))))],
    sales.length > 0 && [h('h2', {}, `On sale at ${s.name}`), sales.map(line)],
    pts.length > 0 && [h('h2', {}, 'PC Optimum offers'), pts.map(x => h('div.row', {}, h('div.g', {}, h('div.n', {}, x.item.name), h('div.mute', {}, x.points.offer.name)), h('div', {}, x.points.offer.story)))],
    h('h2', {}, 'Everything else'), rest.map(line),
    h('p.mute', {}, `Flyers checked ${new Date(data.updated).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}`)];
}
function list() {
  const all = items(), n = all.filter(i => i.on).length, box = h('input', { type: 'text', placeholder: 'Add something else', 'aria-label': 'Add something else', maxlength: 60 });
  const row = i => h(i.on ? 'div.row.on' : 'div.row', {},
    h('label.g.tap', {}, h('input', { type: 'checkbox', checked: i.on, onchange: e => set(i.id, { on: e.target.checked }) }), h('span', {}, h('span.n', {}, i.name), h('span.mute', {}, i.unit))),
    i.on ? h('div.step', {}, h('button', { 'aria-label': `Fewer ${i.name}`, onclick: () => set(i.id, { qty: Math.max(1, i.qty - 1) }) }, '−'), h('span.num', {}, String(i.qty)), h('button', { 'aria-label': `More ${i.name}`, onclick: () => set(i.id, { qty: Math.min(99, i.qty + 1) }) }, '+'))
      : /^c\d+$/.test(i.id) && h('button.btn.alt', { 'aria-label': `Delete ${i.name}`, onclick: () => { saved.custom = saved.custom.filter(c => c.id !== i.id); delete saved.items[i.id]; delete saved.prices[i.id]; save(); draw(); } }, 'Delete'));
  const tick = on => { for (const i of all) saved.items[i.id] = { ...saved.items[i.id], on }; save(); draw(); };
  const known = new Set(Object.values(GROUPS).join(' ').split(' ')), extra = all.filter(i => !known.has(i.id));
  return [h('h1', {}, 'What do you need?'), h('p.mute', {}, 'Tap what you want this week, then Go.'),
    h('div.seg', {}, h('button', { onclick: () => tick(true) }, 'Tick all'), h('button', { disabled: !n, onclick: () => tick(false) }, 'Clear ticks')),
    Object.entries(GROUPS).map(([g, ids]) => [h('h2', {}, g), ids.split(' ').map(id => row(all.find(i => i.id === id)))]),
    h('h2', {}, 'Your extras'), extra.map(row),
    h('form.add', { onsubmit: e => { e.preventDefault(); const name = box.value.trim(); if (!name) return; const id = 'c' + Date.now(); saved.custom.push({ id, name, unit: 'each', qty: 1, typical: 0 }); saved.items[id] = { on: true }; save(); draw(); } }, box, h('button.btn', {}, 'Add')),
    h('h2', {}, 'Send to the other phone'), h('p.mute', {}, 'Sends your ticks and prices as a link. On the other phone, copy the link, open the app and tap Paste link.'),
    h('div.seg', {}, h('button', { onclick: share }, 'Send link'), h('button', { onclick: () => { const c = prompt('Paste the link you were sent:'); if (c) importCode(c); } }, 'Paste link')),
    h('div.go', {}, h('button.btn', { disabled: !n, onclick: go }, n ? `Go: check flyers for ${n} item${n > 1 ? 's' : ''}` : 'Tick something to start'))];
}
async function go() { tab = 'week'; pick = null; data = null; draw(true); await load(); }
function prices() {
  return [h('h1', {}, 'Regular prices'), h('p.mute', {}, 'Non-sale price for one unit at each store. Blanks are estimated.'),
    items().map(i => h('div.row', {}, h('div.g', {}, h('div.n', {}, i.name), h('div.mute', {}, i.unit), h('div.three', {}, Object.entries(STORES).map(([s, S]) => h('label', {}, S.name, h('input', { type: 'number', inputmode: 'decimal', min: 0, max: 999, step: '0.01', value: saved.prices[i.id]?.[s], placeholder: i.typical ? `~${i.typical.toFixed(2)}` : '', onchange: e => { const v = +e.target.value; saved.prices[i.id] = { ...saved.prices[i.id] }; if (v > 0 && v <= 999) saved.prices[i.id][s] = v; else { delete saved.prices[i.id][s]; e.target.value = ''; } save(); } })))))))];
}
function draw(jump) {
  main.replaceChildren(...{ week, list, prices }[tab]().flat(3).filter(Boolean));
  nav.replaceChildren(...[['list', 'List'], ['week', 'Best store'], ['prices', 'Prices']].map(([k, l]) => h('button', { 'aria-current': k === tab ? 'page' : null, onclick: () => { tab = k; draw(true); } }, l)));
  if (jump === true) scrollTo(0, 0);
}
async function load() {
  error = '';
  try { const r = await fetch('data/flyers.json', { cache: 'no-cache' }); if (!r.ok) throw 0; data = await r.json(); } catch { error = 'Check your connection and try again.'; }
  draw();
}
draw(); load(); receive(); addEventListener('hashchange', receive);
document.addEventListener('visibilitychange', () => { if (!document.hidden && tab === 'week') load(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
