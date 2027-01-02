import { STAPLES, GROUPS } from './staples.js';
import { STORES, compare, pointsIn, activeOffers } from './engine.js';
import { meatDeals, saving, cutRules } from './meats.js';
import { DB_URL } from './config.js';
import { LiveList, applyAll, flatten } from './sync.js';
const OWN = /^c\d+$/;
// KEY is where each phone keeps its list and sharing connection. Never change it, not even to rename the app: every phone would look wiped.
const KEY = 'flyer-run', main = document.getElementById('main'), nav = document.getElementById('nav');
const money = n => '$' + n.toFixed(2);
// Everything is written with textContent, so flyer text and shared links can never inject markup.
const h = (tag, props = {}, ...kids) => {
  const [t, ...c] = tag.split('.'), e = document.createElement(t); e.className = c.join(' ');
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat(Infinity).filter(k => k != null && k !== false)); return e;
};
let saved = { items: {}, custom: {}, prices: {} }, data = null, error = '', tab = 'list', pick = null, matching = false, editing = false, when = 'today', ad = null, adTop = 0;
try { saved = clean(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
// The app always opens on Home. Only its own update, mid-trip, comes back to the Shopping screen.
try { if (trip() && sessionStorage.getItem(KEY + '-back')) tab = 'shop'; sessionStorage.removeItem(KEY + '-back'); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { alert('This phone would not save the change. Turn off Private Browsing and try again.'); } };
function trip() { return saved.custom._trip; }
// `custom` holds your own items (c123: name) and new names for built-in ones (eggs: name).
const items = () => [...STAPLES.map(i => ({ ...i, name: saved.custom[i.id] || i.name })), ...Object.entries(saved.custom).filter(([id]) => OWN.test(id)).map(([id, name]) => ({ id, name, unit: 'each', qty: 1, typical: 0, ...cutRules(name) }))].map(i => ({ ...i, on: false, ...saved.items[i.id] }));
// The one way anything is edited: paths like 'items/eggs/on'. null deletes.
const change = (updates, redraw = true) => { applyAll(saved, updates); save(); live?.push(updates); if (redraw) draw(); };
const set = (id, v) => change(Object.fromEntries(Object.entries(v).map(([k, x]) => [`items/${id}/${k}`, x])));
const LIVE = KEY + '-live';
const live = !DB_URL ? null : new LiveList(DB_URL, {
  get: () => { try { return JSON.parse(localStorage.getItem(LIVE) || '{}'); } catch { return {}; } },
  set: v => { try { localStorage.setItem(LIVE, JSON.stringify(v)); } catch {} },
}, tree => { const next = clean(tree); if (JSON.stringify(next) !== JSON.stringify(clean(saved))) { saved = next; save(); gentleDraw(); } }, () => tab === 'list' && gentleDraw());
// An update from the other phone must not wipe out what someone is typing here.
let waiting = false;
const typing = () => main.contains(document.activeElement) && /^(text|number)$/.test(document.activeElement.type);
const gentleDraw = () => { if (typing()) waiting = true; else draw(); };
main.addEventListener('focusout', () => setTimeout(() => { if (waiting && !typing()) draw(); }, 300));
// Sizes never filter the flyers. They only make a small pack and a big one comparable.
const sizeText = i => /^\d/.test(i.unit) && !i.exact ? `any size, compared per ${i.unit}` : i.unit;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sunday = () => { const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); return d; };
const nice = d => new Date(d + 'T12:00').toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' });

function encode() { return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(saved)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); }
// Keep only the fields we know, with the types we expect.
function clean(x) {
  const num = (v, max) => Number.isFinite(+v) && +v >= 0 && +v <= max ? +v : 0, out = { items: {}, custom: {}, prices: {} };
  // Older versions stored extras as an array.
  const extras = Array.isArray(x.custom) ? x.custom.map(c => [c.id, c.name]) : Object.entries(x.custom || {});
  for (const [id, name] of extras.slice(0, 200)) if ((OWN.test(id) || STAPLES.some(i => i.id === id)) && name) out.custom[id] = String(name).slice(0, 60);
  const ids = new Set([...STAPLES.map(i => i.id), ...Object.keys(out.custom)].sort());
  for (const [id, v] of Object.entries(x.items || {})) if (ids.has(id)) { out.items[id] = {}; if ('on' in v) out.items[id].on = !!v.on; if ('qty' in v) out.items[id].qty = Math.max(1, Math.round(num(v.qty, 99))); }
  for (const [id, v] of Object.entries(x.prices || {})) if (ids.has(id)) { out.prices[id] = {}; for (const s in STORES) if (num(v[s], 999)) out.prices[id][s] = num(v[s], 999); }
  // The shopping trip: which store, and what's in the cart. Kept under `custom` and `prices` because the database rules refuse new top-level names.
  if (STORES[x.custom?._trip]) out.custom._trip = x.custom._trip;
  for (const id of Object.keys(x.prices?._cart || {})) if (ids.has(id)) (out.prices._cart ||= {})[id] = 1;
  const sort = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, v && typeof v === 'object' ? sort(v) : v]));
  return sort(out);
}
function receive() {
  const hash = location.hash; if (!/^#[sj]=/.test(hash)) return;
  if (hash[1] === 'j' && navigator.standalone === false) { alert('If CartScout is on your home screen: copy this page’s link, open the app from its icon, and tap Join at the bottom of the Home tab.'); }
  history.replaceState(null, '', location.pathname);
  importCode(hash);
}
function importCode(code) {
  const j = code.match(/#j=([0-9a-f]{32})/); if (j && live) return join(j[1]);
  try {
    const raw = atob(code.replace(/^.*#s=/, '').trim().replace(/-/g, '+').replace(/_/g, '/')), x = clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0)))));
    if (confirm('Replace the list and prices on this phone with the ones you were sent?')) { saved = x; save(); draw(); }
  } catch { alert("That link is incomplete. Ask for it to be sent again."); }
}
async function join(code) {
  if (code === live.code) return alert('This phone is already on that list.');
  try {
    if (!await live.peek(code)) return alert('That shared list doesn’t exist. Ask for a new invite.');
    if (confirm('Join the shared list? It replaces the list and prices on this phone.')) { live.join(code); draw(); }
  } catch { alert('Couldn’t reach the shared list. Check your connection and try again.'); }
}
async function startLive() { try { await live.create(clean(saved)); draw(); invite(); } catch { alert('Couldn’t start sharing. Check your connection and try again.'); } }
const invite = () => send('Join our grocery list', `${location.origin}${location.pathname}#j=${live.code}`);
const askLink = () => { const c = prompt('Paste the link you were sent:'); if (c) importCode(c.trim()); };
const share = () => send('Our grocery list', `${location.origin}${location.pathname}#s=${encode()}`);
const STATUS = { live: 'Connected. Changes appear on both phones.', offline: 'Offline. Your changes will send when you’re back online.', missing: 'The shared list is gone. Stop sharing and start a new one.', refused: 'The database refused the connection.' };
function sharing() {
  if (!live) return [h('h2', {}, 'Send to the other phone'), h('p.mute', {}, 'Sends your ticks and prices as a link. On the other phone, copy the link, open the app and tap Paste link.'),
    h('div.seg', {}, h('button', { onclick: share }, 'Send link'), h('button', { onclick: askLink }, 'Paste link'))];
  if (!live.code) return [h('h2', {}, 'Share one live list'), h('p.mute', {}, 'One phone starts and sends the invite. The other copies the link, opens the app and taps Join.'),
    h('div.seg', {}, h('button', { onclick: startLive }, 'Start sharing'), h('button', { onclick: askLink }, 'Join'))];
  return [h('h2', {}, 'Shared list'), h('p.mute', { role: 'status' }, STATUS[live.status] || 'Connecting…'),
    h('div.seg', {}, h('button', { onclick: invite }, 'Send invite'), h('button', { onclick: () => { if (confirm('Stop sharing on this phone? It keeps its own copy.')) { live.leave(); draw(); } } }, 'Stop sharing')), h('p.mute', {}, 'Anyone with the invite link can see and change this list.')];
}
async function send(title, url) {
  try { if (navigator.share) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url); alert('Link copied.'); } }
  catch (e) { if (e.name !== 'AbortError') prompt('Copy this link:', url); }
}

const amountOf = ({ qty, amount: a }) => qty * a >= 1000 ? `${+(qty * a / 1000).toFixed(2)} kg` : `${qty * a} g`; // only for items sold by weight
const flyerPer = x => x.deal?.offer.per && h('div.mute', {}, `${money(x.deal.offer.price)}/${x.deal.offer.per}`); // exactly as the ad prints it
const why = x => x.source === 'sale' ? [x.deal.offer.member && 'members only', x.deal.swap && 'substitute', x.deal.check, x.deal.sizeUnknown && 'size not in flyer', x.deal.offer.per && `total is for ${amountOf(x.item)}`, x.deal.packs > 1 && `${x.deal.packs} packs`, x.deal.offer.multi && `${x.deal.offer.multi} for ${money(x.deal.offer.price)}`, x.deal.offer.note].filter(Boolean).join(' · ')
  : { yours: 'your regular price', estimate: 'estimated from your other stores', placeholder: 'rough guess' }[x.source];
const pic = o => o.img && /^https?:\/\//.test(o.img) && h('img', { src: o.img.replace(/^http:/, 'https:'), alt: '', loading: 'lazy', onerror: e => e.target.remove() });

const saves = d => d && [d.save > 0 && h('div.sale', {}, `save ${d.about ? 'about ' : ''}${d.upTo ? 'up to ' : ''}${money(d.save)}${d.perLb ? '/lb' : ''}`), h('div.sale', {}, `${d.upTo ? 'up to ' : ''}${d.pct}% off`)];
const says = o => o.story && (STORES[o.store].loblaw || !pointsIn(o.story)) && h('div.mute', {}, `Flyer says: ${o.story}`); // the store's own words

const theDay = () => when === 'today' ? iso(new Date()) : iso(sunday());
const preload = s => s?.match.forEach(m => [logoUrl(data.flyers[m.offer.flyer]), ...tiles(m.offer).map(t => t.url)].forEach(u => u && loadTile(u))); // ready before you lose signal
function week() {
  if (error) return [h('h1', {}, 'Flyers didn’t load'), h('p', {}, error), h('button.btn', { onclick: load }, 'Try again')];
  if (!data) return [h('p.mute', {}, 'Checking the flyers…')];
  const day = theDay(), r = compare(items(), saved.prices, data, day), [a, b] = r.stores;
  const top = [dayPicker()];
  // The refresh runs twice a day, so two days of silence means it's broken.
  if (Date.now() - new Date(data.updated) > 48 * 36e5) top.push(h('div.warn', {}, `Flyers haven’t updated since ${new Date(data.updated).toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' })}. Prices and stores may be out of date.`));
  // Every store is always listed. One without a flyer says so instead of disappearing.
  const absent = r.missing.map(s => h('div.store.none', {}, h('div', {}, h('b', {}, STORES[s].name), h('div.mute', {}, `No flyer for ${nice(day)} yet, so it’s not compared`))));
  if (r.stores.length < 2) {
    return [h('h1', {}, 'Waiting on flyers'), ...top, h('p.mute', {}, 'I won’t pick a store until at least two have flyers to compare.'), ...absent];
  }
  if (!a.rows.length && !r.unpriced.length) return [h('h1', {}, 'Nothing to compare yet'), ...top, h('p', {}, 'Tick what you need on the Home tab, then tap Go.')];
  preload(r.stores.find(x => x.id === (pick || a.id)));
  const gap = b.total - a.total, close = gap < 5, s = r.stores.find(x => x.id === pick) || a;
  const sales = s.rows.filter(x => x.source === 'sale').sort((x, y) => y.saved - x.saved), rest = s.rows.filter(x => x.source !== 'sale'), pts = s.points.filter(x => x.pts), other = s.points.filter(x => !x.pts), big = s.rows.filter(x => x.bulk);
  const per = i => i.unit === 'each' ? 'each' : `per ${i.priceFor || i.unit}`;
  const line = x => h('div.row', {}, x.deal && pic(x.deal.offer), h('div.g', {}, h('div.n', {}, x.item.name, x.item.qty > 1 && ` × ${x.item.qty}`), x.deal && h('div.mute', {}, x.deal.offer.name), x.deal && says(x.deal.offer), h('div.mute', {}, why(x))), h('div.num', { style: 'text-align:right' }, money(x.cost), flyerPer(x), x.saved > 0 && h('div.sale', {}, `save ${money(x.saved)}`), x.saved > 0 && h('div.sale', {}, `${Math.round(x.saved / (x.cost + x.saved) * 100)}% off`)));
  const extra = ({ item, offer: o, pts, check }) => h('div.row', {}, h('div.g', {}, h('div.n', {}, item.name), h('div.mute', {}, o.name), o.story.trim() !== pts && pts && h('div.mute', {}, `Flyer says: ${o.story}`), check && h('div.mute', {}, check)),
    h('div.num', { style: 'text-align:right' }, h('b', {}, pts || o.story), o.price && h('div.mute', {}, `${o.multi ? `${o.multi} for ` : ''}${money(o.price)}${o.per ? `/${o.per}` : ''}`)));
  return [...top,
    !a.rows.length ? h('p', {}, 'Your own items have no usual price, so I can’t total them. Pick any store below to shop.') : h('section.hero', {}, h('div', {}, close ? 'Close call, slight edge to' : 'Best place to shop'), h('h1', {}, a.name), h('div.big.num', {}, money(a.total)), h('div', {}, a.rows.some(x => x.base !== 'yours') ? `About ${money(a.without)} without sales, so roughly ${money(a.saved)} saved.` : `${money(a.without)} without sales. You save ${money(a.saved)}.`)),
    h('h2', {}, 'Compare stores'), r.stores.map(x => h('button.store', { 'aria-pressed': String(x === s), onclick: () => { pick = x.id; draw(); } }, h('div', {}, h('b', {}, x.name), h('div.mute', {}, a.rows.length ? `${x.count('sale')} sale item${x.count('sale') === 1 ? '' : 's'}, save ${money(x.saved)}` : `${x.own.length || 'None'} of your items in the flyer`)), a.rows.length > 0 && h('div.num', { style: 'text-align:right' }, h('b', {}, money(x.total)), x !== a && h('div.mute', {}, `+${money(x.total - a.total)}`)))), absent,
    sales.length > 0 && [h('h2', {}, `On sale at ${s.name}`), sales.map(line)],
    s.own.length > 0 && [h('h2', {}, `Your own items in the ${s.name} flyer`), h('p.mute', {}, 'Matched by name only, so check the ad. Not counted in the totals.'),
      s.own.map(({ item, offer: o }) => h('div.row', {}, pic(o), h('div.g', {}, h('div.n', {}, item.name), h('div.mute', {}, o.name), says(o)), h('div.num', { style: 'text-align:right' }, money(o.price) + (o.per ? `/${o.per}` : ''), saves(saving(o)))))],
    big.length > 0 && [h('h2', {}, 'Bigger packs, better value'), h('p.mute', {}, 'You pay more today but less for the amount you get. Not counted in the totals.'),
      big.map(({ item, base, bulk: b }) => h('div.row', {}, pic(b.offer), h('div.g', {}, h('div.n', {}, item.name), h('div.mute', {}, b.offer.name),
        h('div.mute', {}, [`Works out to ${money(b.each)} ${per(item)}, instead of ${base === 'yours' ? '' : 'about '}${money(b.usual)}`, b.offer.member && 'members only', b.check].filter(Boolean).join(' · '))), h('div.num', { style: 'text-align:right' }, money(b.cost))))],
    pts.length > 0 && [h('h2', {}, 'PC Optimum offers'), pts.map(extra)],
    other.length > 0 && [h('h2', {}, 'Other offers'), other.map(extra)],
    rest.length > 0 && [h('h2', {}, 'Everything else'), rest.map(line)],
    r.unpriced.length > 0 && h('p.mute', {}, `Not in the totals, because I don’t know the usual price: ${r.unpriced.map(i => i.name).join(', ')}.`),
    h('p.mute', {}, `Flyers checked ${new Date(data.updated).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}`),
    h('div.go', {}, h('button.btn', { onclick: () => { tab = 'shop'; matching = false; change({ 'custom/_trip': s.id }, false); draw(true); } }, `Shop here: ${s.name}${s.rows.length ? `, ${money(s.total)}` : ''}`))];
}
// The trip: everything ticked on the list, in the order of the list, with this store's prices when there are any.
function shop() {
  const id = trip(), name = STORES[id].name, all = items(), want = all.filter(i => i.on), cart = saved.prices._cart || {}, day = theDay();
  const s = data && compare(all, saved.prices, data, day).stores.find(x => x.id === id), of = i => s?.rows.find(r => r.item.id === i.id), ad = i => s?.matches && s.match.find(m => m.item.id === i.id && !m.iffy);
  if (matching && s) return matchScreen(s);
  preload(s);
  const row = i => {
    const x = of(i), m = ad(i), got = !!cart[i.id], own = s?.own.find(o => o.item.id === i.id);
    return h(got ? 'div.row.got' : 'div.row', {},
      h('label.g.tap', {}, h('input', { type: 'checkbox', checked: got, onchange: e => change({ [`prices/_cart/${i.id}`]: e.target.checked ? 1 : null }) }),
        h('span', {}, h('span.n', {}, i.name, i.qty > 1 && ` × ${i.qty}`), !got && x?.deal && h('span.mute', {}, [x.deal.offer.name, why(x)].filter(Boolean).join(' · ')), !got && own && h('span.mute', {}, `In the flyer, check it’s the right one: ${own.offer.name}, ${money(own.offer.price)}${own.offer.per ? `/${own.offer.per}` : ''}`), !got && m && h('span.sale', {}, `Price match: ${STORES[m.store].name} ad, ${m.offer.multi ? `${m.offer.multi} for ` : ''}${money(m.offer.price)}`))),
      x && h('div.num', { style: 'text-align:right' }, money(x.cost), !got && flyerPer(x), !got && x.source === 'sale' && h('div.sale', {}, 'sale')));
  };
  const left = want.filter(i => !cart[i.id]), got = want.filter(i => cart[i.id]), known = new Set(Object.values(GROUPS).join(' ').split(' '));
  const sections = [...Object.entries(GROUPS).map(([g, ids]) => [g, ids.split(' ')]), ['Your own items', left.filter(i => !known.has(i.id)).map(i => i.id)]];
  const done = () => {
    if (!confirm(got.length ? `Finish shopping? ${got.length} in the cart will be unticked on your list.${left.length ? ` ${left.length} you didn’t get will stay ticked.` : ''}` : 'Nothing is in the cart. End this trip? Your list stays as it is.')) return;
    tab = 'list'; matching = false;
    change({ ...Object.fromEntries(got.map(i => [`items/${i.id}/on`, false])), ...Object.fromEntries(Object.keys(cart).map(k => [`prices/_cart/${k}`, null])), 'custom/_trip': null }, false); draw(true);
  };
  return [h('h1', {}, `Shopping at ${name}`), h('p.mute', {}, `${got.length} of ${want.length} in the cart${s?.rows.length ? ` · about ${money(s.total)} in all` : ''}`),
    s && h('button.btn.pm', { disabled: !s.match.length, onclick: () => { matching = true; draw(true); } }, s.match.length ? `Price match: ${s.match.length} ad${s.match.length > 1 ? 's' : ''} to show` : 'Price match: no better ads right now'),
    data && !s && h('p.mute', {}, `No ${name} flyer for ${nice(day)}, so there are no prices here.`),
    !want.length && h('p', {}, 'Nothing is ticked. Tick items on the Home tab and they’ll show up here.'),
    want.length > 0 && !left.length && h('p', {}, h('b', {}, 'That’s everything.')),
    sections.map(([g, ids]) => { const rows = ids.map(k => left.find(i => i.id === k)).filter(Boolean); return rows.length > 0 && [h('h2', {}, g), rows.map(row)]; }),
    got.length > 0 && [h('h2', {}, 'In the cart'), got.map(row)],
    h('div.seg', { style: 'margin-top:28px' }, h('button', { onclick: () => { tab = 'week'; pick = id; draw(true); } }, 'Change store'), h('button', { onclick: done }, 'Done shopping'))];
}
// Flyer pages come as 256px tiles, with rows counted from the BOTTOM. Work out which ones cover the part we want.
function tiles({ view: v, flyer }) {
  const f = data.flyers[flyer]; if (!v || !f?.path || !/^flyers\/[\w-]+\/$/.test(f.path)) return [];
  const out = [];
  for (let c = Math.floor(v.x / 256); c * 256 < Math.min(v.x + v.w, f.width); c++) for (let r = Math.max(0, Math.floor((f.height - v.y - v.h) / 256)); r * 256 < f.height - v.y; r++)
    out.push({ url: `https://f.wishabi.net/${f.path}${f.zoom}_${c}_${r}.jpg`, x: c * 256 - v.x, bottom: f.height - r * 256 - v.y });
  return out;
}
const loaded = new Map();
const loadTile = url => {
  if (!loaded.has(url)) loaded.set(url, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { loaded.delete(url); no(); }; i.src = url; }));
  loaded.get(url).catch(() => {}); return loaded.get(url);
};
const logoUrl = f => /^https?:\/\/images\.wishabi\.net\//.test(f?.logo || '') && f.logo.replace(/^http:/, 'https:');
// Store logo and flyer dates, above the picture and kept separate from it: the flyer itself is never altered.
function strip(m) {
  const f = data.flyers[m.offer.flyer], src = logoUrl(f), name = STORES[m.store].name;
  return h('div.strip', {}, src ? h('img', { src, alt: name, onerror: e => e.target.replaceWith(h('b', {}, name)) }) : h('b', {}, name), h('div', {}, `${name} flyer`, h('br'), `${nice((f || m.offer).from)} to ${nice(m.offer.to)}`));
}
function clip(m) {
  const v = m.offer.view, list = tiles(m.offer), back = () => pic(m.offer) || h('p.mute', {}, 'No picture for this one.');
  if (!list.length) return h('div.clip', {}, strip(m), back());
  const c = h('canvas', { width: v.w, height: v.h, role: 'img', 'aria-label': `${STORES[m.store].name} flyer: ${m.offer.name}, ${money(m.offer.price)}` }), box = h('div.clip', {}, strip(m), c), g = c.getContext('2d');
  Promise.all(list.map(t => loadTile(t.url).then(i => g.drawImage(i, t.x, t.bottom - i.height)))).then(() => { g.strokeStyle = '#d3222a'; g.lineWidth = 6; g.strokeRect(...v.item); }, () => c.replaceWith(back()));
  return box;
}
function matchScreen(s) {
  const card = m => h('section.ad', {},
    h('div.adhead', {}, h('b', {}, m.item.name), h('div.adprice.num', {}, (m.offer.multi ? `${m.offer.multi}/` : '') + money(m.offer.price) + (m.offer.per ? `/${m.offer.per}` : ''))),
    clip(m), h('p.n', {}, m.offer.name), h('p.mute', {}, `${m.item.qty > 1 ? `For ${m.item.qty}. ` : ''}Saves ${m.sure ? '' : 'about '}${money(m.gain)}.${!m.offer.multi && m.packs > 1 ? ` Price is for one.` : ''}${m.check ? ` Before you ask, ${m.check}.` : ''}`));
  const good = s.match.filter(m => !m.iffy), ask = s.match.filter(m => m.iffy);
  return [h('button.btn.alt', { onclick: () => { matching = false; draw(true); } }, '‹ Back'), h('h1', { style: 'margin-top:16px' }, `Price match at ${s.name}`),
    h('p.mute', {}, 'Tell the cashier before they start scanning, then show each ad. The brand and size must be the same or comparable, up to 4 of each item. The store has the final say.'),
    !s.matches && h('div.warn', {}, `Ask first: I haven’t confirmed that ${s.name} price matches.`),
    good.length > 0 && h('p', {}, h('b', {}, `Up to ${money(s.matchGain)} off`)), good.map(card),
    ask.length > 0 && [h('h2', {}, 'Worth asking, may be refused'), h('p.mute', {}, 'These come from a store with the same owner, or the flyer doesn’t give the size or name your exact kind. Not counted in the savings.'), ask.map(card)]];
}
// Tick an item by name, making it one of your own items if the list doesn't have it.
function addNamed(name) {
  const have = items().find(i => i.name.toLowerCase() === name.toLowerCase()), id = have ? have.id : 'c' + Date.now();
  change({ ...(!have && { [`custom/${id}`]: name }), [`items/${id}/on`]: true });
}
// Dinners start here: which meats are in the flyers for shopping day, and what a pound costs. Opens on Sunday, their usual day.
function openMeat() { tab = 'meat'; ad = null; when = 'sunday'; draw(true); load(); }
function dayPicker() {
  return h('div.seg', { role: 'group', 'aria-label': 'Shopping day' }, [['today', 'Today'], ['sunday', `Sunday, ${sunday().toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}`]].map(([k, l]) => h('button', { 'aria-pressed': String(when === k), onclick: () => { when = k; pick = null; draw(); } }, l)));
}
function meat() {
  const back = () => { tab = 'list'; draw(true); }, head = [h('button.btn.alt', { onclick: back }, '‹ Back'), h('h1', { style: 'margin-top:16px' }, 'Meat in the flyers')];
  if (error) return [...head, h('p', {}, error), h('button.btn', { onclick: load }, 'Try again')];
  if (!data) return [...head, h('p.mute', {}, 'Checking the flyers…')];
  // One ad, shown on its flyer page. Looked up by id, because new flyers can arrive while it's open.
  const open = ad && activeOffers(data, theDay()).find(o => o.id === ad);
  if (open) {
    const close = () => { ad = null; draw(); scrollTo(0, adTop); };
    return [h('button.btn.alt', { onclick: close }, '‹ Back to meat'), h('section.ad', {},
      h('div.adhead', {}, h('b', {}, STORES[open.store].name), h('div.adprice.num', {}, `${open.multi ? `${open.multi}/` : ''}${money(open.price)}${open.per ? `/${open.per}` : ''}`)),
      clip({ offer: open, store: open.store }), h('p.n', {}, open.name), says(open), open.desc && h('p.mute', {}, open.desc))];
  }
  ad = null;
  const day = theDay(), all = items(), d = meatDeals(data, day), r = compare([], {}, data, day), known = d.contested;
  const row = x => h('button.row.meatrow', { 'aria-label': `See the ${STORES[x.offer.store].name} flyer: ${x.offer.name}`, onclick: () => { ad = x.offer.id; adTop = scrollY; draw(true); } }, pic(x.offer), h('div.g', {}, h('div.n', {}, STORES[x.offer.store].name), h('div.mute', {}, x.offer.name), (!x.deal || x.deal.about) && says(x.offer),
    h('div.mute', {}, [`until ${nice(x.offer.to)}`, x.offer.member && 'members only', x.check, x.offer.note].filter(Boolean).join(' · '))),
    h('div.num', { style: 'text-align:right' }, x.lb ? h('b', {}, `${x.lb.upTo ? 'from ' : ''}${money(x.lb.each)}/lb`) : h('span.mute', {}, 'weight not given'), saves(x.deal), !x.offer.per && h('div.mute', {}, `${x.offer.multi ? `${x.offer.multi}/` : ''}${money(x.offer.price)}${x.offer.multi ? '' : ' a pack'}`)));
  const group = ({ meat: m, ads }) => {
    const i = all.find(a => a.id === m.id) || all.find(a => a.name.toLowerCase() === m.name.toLowerCase()), on = !!i?.on;
    return [h('div.meathead', {}, h('h3', {}, i?.name || m.name), h('button.btn' + (on ? '.alt' : ''), { 'aria-label': `${on ? 'Remove' : 'Add'} ${m.name}`, onclick: () => on ? set(i.id, { on: false }) : i ? set(i.id, { on: true }) : addNamed(m.name) }, on ? '✓ On list' : 'Add')), ads.map(row)];
  };
  const [w, w2] = d.wins, n = all.filter(i => i.on).length;
  return [...head, h('p.mute', {}, 'Compared by the pound. Tap an ad to see it in the flyer. “About” means the flyer prints no saving, so it’s an estimate.'), dayPicker(),
    w && h('div.warn', {}, w2?.[1] === w[1] ? `No single store wins: ${d.wins.filter(x => x[1] === w[1]).map(x => STORES[x[0]].name).join(' and ')} are tied.` : `Of the ${known} meats below at more than one store, ${STORES[w[0]].name} is cheapest on ${w[1]}.`),
    d.groups.length > 1 && h('div.seg.jump', {}, d.groups.map(g => h('button', { onclick: () => main.querySelector(`#m-${g.id}`).scrollIntoView({ behavior: 'smooth' }) }, g.name.split(' ')[0]))),
    d.groups.map(g => [h('h2.kind', { id: `m-${g.id}` }, g.name), g.meats.map(group)]),
    d.none.length > 0 && h('p.mute', { style: 'margin-top:20px' }, `Not in any flyer: ${d.none.map(m => all.find(i => i.id === m.id).name).join(', ')}.`),
    r.missing.length > 0 && h('p.mute', {}, `No flyer for ${nice(day)} yet: ${r.missing.map(s => STORES[s].name).join(', ')}.`),
    h('div.go', {}, h('button.btn', { onclick: back }, n ? `Back to my list, ${n} item${n > 1 ? 's' : ''}` : 'Back to my list'))];
}
function list() {
  const all = items(), n = all.filter(i => i.on).length, box = h('input', { type: 'text', placeholder: 'e.g. Pickles', 'aria-label': 'New item name', enterkeyhint: 'done', maxlength: 60 });
  const row = i => h(i.on ? 'div.row.on' : 'div.row', {},
    h('label.g.tap', {}, h('input', { type: 'checkbox', checked: i.on, onchange: e => set(i.id, { on: e.target.checked }) }), h('span', {}, h('span.n', {}, i.name), h('span.mute', {}, sizeText(i)))),
    editing ? h('button.btn.alt', { 'aria-label': `Rename ${i.name}`, onclick: () => rename(i) }, 'Rename') : i.on ? h('div.step', {}, h('button', { 'aria-label': `Fewer ${i.name}`, onclick: () => set(i.id, { qty: Math.max(1, i.qty - 1) }) }, '−'), h('span.num', {}, String(i.qty)), h('button', { 'aria-label': `More ${i.name}`, onclick: () => set(i.id, { qty: Math.min(99, i.qty + 1) }) }, '+'))
      : OWN.test(i.id) && h('button.btn.alt', { 'aria-label': `Delete ${i.name}`, onclick: () => change(Object.fromEntries(Object.keys(flatten({ items: { [i.id]: saved.items[i.id] || {} }, prices: { [i.id]: saved.prices[i.id] || {} }, custom: { [i.id]: '' } })).map(k => [k, null]))) }, 'Delete'));
  const tick = on => change(Object.fromEntries(all.map(i => [`items/${i.id}/on`, on])));
  const add = name => {
    if (!name) return;
    addNamed(name);
    main.querySelector('.add input').focus(); // ready for the next one
  };
  const rename = i => {
    const name = prompt('New name:', i.name)?.trim().slice(0, 60); if (!name || name === i.name) return;
    change({ [`custom/${i.id}`]: STAPLES.some(s => s.id === i.id && s.name === name) ? null : name });
  };
  const known = new Set(Object.values(GROUPS).join(' ').split(' ')), extra = all.filter(i => !known.has(i.id));
  return [h('div.brand', {}, h('img', { src: 'logo.png', alt: '', width: 76, height: 76 }), h('div', {}, h('h1', {}, 'CartScout'), h('p.mute', {}, 'Find it cheaper. Shop smarter.'))), h('p.mute', {}, 'Tap what you want this week, then Go.'),
    h('button.btn.meatgo', { onclick: openMeat }, 'What meat is on sale this week?'),
    h('h2', {}, 'New Items to Add'), h('p.mute', {}, 'Anything you add stays on your list for next time.'),
    h('form.add', { onsubmit: e => { e.preventDefault(); add(box.value.trim()); } }, box, h('button.btn', {}, 'Add')), extra.map(row),
    h('div.seg', {}, h('button', { onclick: () => tick(true) }, 'Tick all'), h('button', { disabled: !n, onclick: () => tick(false) }, 'Clear ticks'), h('button', { 'aria-pressed': String(editing), onclick: () => { editing = !editing; draw(); } }, editing ? 'Done' : 'Edit names')),
    Object.entries(GROUPS).map(([g, ids]) => [h('h2', {}, g), ids.split(' ').map(id => row(all.find(i => i.id === id)))]),
    sharing(),
    h('div.go', {}, h('button.btn', { disabled: !n, onclick: go }, n ? `Go: check flyers for ${n} item${n > 1 ? 's' : ''}` : 'Tick something to start'))];
}
async function go() { tab = 'week'; matching = false; pick = null; data = null; draw(true); await load(); }
// A new version is ready: load it by itself, but never mid-typing, while comparing stores, or with an ad on screen at the till.
let newer = false, worker = null;
function refresh() { if (newer && !typing() && !matching && !editing && tab !== 'week' && tab !== 'meat') { newer = false; try { if (tab === 'shop') sessionStorage.setItem(KEY + '-back', '1'); } catch {} location.reload(); } }
function draw(jump) {
  waiting = false;
  if (tab === 'shop' && !trip()) { tab = 'list'; matching = false; } // finished on the other phone
  main.replaceChildren(...{ week, list, shop, meat }[tab]().flat(Infinity).filter(Boolean));
  nav.replaceChildren(...[['list', 'Home'], ['week', 'Best store'], trip() && ['shop', 'Shopping']].filter(Boolean).map(([k, l]) => h('button', { 'aria-current': k === (tab === 'meat' ? 'list' : tab) ? 'page' : null, onclick: () => { tab = k; matching = editing = false; ad = null; draw(true); } }, l)));
  if (jump === true) { scrollTo(0, 0); refresh(); }
}
async function load() {
  error = '';
  try { const r = await fetch('data/flyers.json', { cache: 'no-cache' }); if (!r.ok) throw 0; data = await r.json();
    // Old flyer pictures are useless once the flyers change.
    if (localStorage.getItem(KEY + '-pics') !== data.updated) { localStorage.setItem(KEY + '-pics', data.updated); await self.caches?.delete('flyer-pics'); } } catch { error = 'Check your connection and try again.'; }
  gentleDraw();
}
draw(); load(); receive(); live?.connect(); setInterval(() => live?.flush(), 15000); addEventListener('online', () => live?.connect()); addEventListener('hashchange', receive);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; live?.connect(); refresh(); worker?.update().catch(() => {}); if (tab === 'week' || tab === 'meat') load(); });
if ('serviceWorker' in navigator) {
  let had = navigator.serviceWorker.controller; // the very first install is not an update
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { newer = true; refresh(); } had = true; });
  navigator.serviceWorker.register('sw.js').then(r => { worker = r; }).catch(() => {});
}
