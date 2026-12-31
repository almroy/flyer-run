// Pulls the weekly flyers for each store and writes app/data/flyers.json.
// Uses an unofficial Flipp feed. A flyer that looks wrong is skipped; if most do, it exits non-zero and leaves the old file alone.
import { readFile, writeFile } from 'node:fs/promises';
import { STAPLES } from '../app/staples.js';
import { matchType } from '../app/engine.js';
import { isMeat } from '../app/meats.js';
const POSTAL = process.env.POSTAL_CODE || 'L2T1A1', API = 'https://backflipp.wishabi.com/flipp';
const MERCHANT = { 'No Frills': 'nofrills', Walmart: 'walmart', 'Real Canadian Superstore': 'superstore', Zehrs: 'zehrs', Sobeys: 'sobeys' };
const get = async p => {
  for (let t = 0; ; t++) {
    try {
      const r = await fetch(`${API}/${p}?locale=en-ca&postal_code=${POSTAL}`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (t >= 2) throw e; await new Promise(r => setTimeout(r, 2000 * (t + 1))); }
  }
};
const day = s => s.slice(0, 10), MONTHS = 'january february march april may june july august september october november december'.split(' ');
// The feed's dates can be narrower than the printed ones, so prefer the dates in the flyer's name.
export function flyerDates(f) {
  const d = [...f.name.matchAll(new RegExp(`(${MONTHS.join('|')})\\s+(\\d{1,2})`, 'gi'))].map(m => `${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`);
  if (d.length !== 2) return { from: day(f.valid_from), to: day(f.valid_to) };
  // A flyer printed "December 31 - January 6" can have a feed date of January 1: it still starts in the old year.
  const y = +f.valid_from.slice(0, 4) - (d[0] > '12' && f.valid_from.slice(5, 7) === '01' ? 1 : 0);
  return { from: `${y}-${d[0]}`, to: `${d[1] < d[0] ? y + 1 : y}-${d[1]}` };
}
// The part of the flyer page to show a cashier: the item plus enough around it to include the price.
export function viewOf(i, pages) {
  const cx = (i.left + i.right) / 2, pg = pages?.find(p => cx >= p.left && cx <= p.right);
  if (!pg || ![i.left, i.right, i.top, i.bottom].every(Number.isFinite)) return null;
  const top = 0 - pg.top, H = pg.top - pg.bottom, W = pg.right - pg.left, iw = i.right - i.left, ih = i.top - i.bottom;
  const w = Math.min(W, Math.max(760, iw * 1.3)), h = Math.min(H, Math.max(620, ih * 1.6));
  const at = (mid, size, lo, len) => Math.min(Math.max(mid - size / 2, lo), lo + len - size);
  const x = at(cx, w, pg.left, W), y = at(-(i.top + i.bottom) / 2, h, top, H);
  const [X, Y, w2, h2] = [x, y, w, h].map(Math.round);
  return { x: X, y: Y, w: w2, h: h2, item: [i.left - X, -i.top - Y, iw, ih].map(Math.round) };
}
// Sobeys keeps the brand apart from the name ("Butter") and lists sizes and other products only in the description
// ("Parchment Paper" + "35 ft, Foil Wrap 25 ft"). The other stores print all of it in the name, so build the same thing.
export function fullName(i, desc = '') {
  const brand = (i.brand || '').replace(/\s*\|\s*/g, '/'), n = i.name || '';
  const more = desc.replace(/\s+/g, ' ').replace(/\s*\b(product of|cut by|available)\b.*/i, '').trim().slice(0, 160);
  return (brand && !n.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${n}` : n) + (more ? `, ${more}` : '');
}
// Some ads leave out "/lb" but print the matching price per kg ("4.49 ... 9.90/kg", also typed "9:90/kg" and "15 41/kg").
export const kgSays = (o, i) => [...`${o.name} ${i.description || ''} ${i.disclaimer_text || ''}`.matchAll(/(\d+)(?:[.: ](\d{1,2}))?\s*\/\s*kg/gi)].some(m => o.price && Math.abs(+`${m[1]}.${m[2] || 0}` / 2.2046 - o.price) < 0.06);
// Everything about one flyer. Throws if any of it looks wrong, so half a flyer is never published.
async function loadFlyer(f) {
  const d = await get(`flyers/${f.id}`), items = d.items || d, store = MERCHANT[f.merchant], dates = flyerDates(f), seen = new Set(), offers = [];
  if (!Array.isArray(items) || items.length < 20) throw new Error('looks empty');
  const flyer = { store, name: f.name, ...dates, path: f.path, logo: f.merchant_logo || null, width: f.width, height: f.height, zoom: (f.resolutions || []).length - 1 };
  for (const i of items) {
    const name = i.name && (store === 'sobeys' ? fullName(i) : i.name), key = `${(name || '').toLowerCase()}|${i.price}`;
    if (!name || seen.has(key)) continue;
    seen.add(key);
    offers.push({ id: i.id, store, name, price: Number(i.price) || null, from: dates.from,
      to: i.valid_to && i.valid_to < f.valid_to ? day(i.valid_to) : dates.to, img: i.cutout_image_url || null, view: viewOf(i, d.pages) });
  }
  if (offers.filter(o => o.price).length < 10) throw new Error('has almost no prices');
  // Sizes, per-pound pricing and member prices only exist on the detail record. Fetch it for list items only.
  const detail = async o => { const r = await get(`items/${o.id}`); return r.item || r; }, details = new Map();
  const vague = offers.filter(o => o.store === 'sobeys' && o.price);
  for (let k = 0; k < vague.length; k += 5) await Promise.all(vague.slice(k, k + 5).map(async o => { const i = await detail(o); details.set(o, i); o.name = fullName({ name: o.name }, i.description || ''); }));
  const loose = STAPLES.map(({ need, ...s }) => s), want = offers.filter(o => loose.some(s => matchType(s, o)) || isMeat(o));
  for (const o of want) {
    const i = details.get(o) || await detail(o);
    o.price = Number(i.current_price) || null;
    o.desc = i.description || ''; o.story = i.sale_story || ''; o.note = i.disclaimer_text || '';
    if (+i.dollars_off > 0) o.off = +i.dollars_off; if (+i.percent_off > 0) o.pct = +i.percent_off;
    if (/\blb\b/i.test(i.price_text || '') || kgSays(o, i)) o.per = 'lb';
    if (/\/\s*100\s*g\b/i.test(i.price_text || '')) o.per = '100 g';
    // "2/ $10 or $6.29 EA."
    const multi = (i.pre_price_text || '').match(/^\s*(\d+)\s*(?:\/|for)/i);
    if (multi && +multi[1] > 1) { o.multi = +multi[1]; o.each = +(i.price_text || '').match(/\$?(\d+\.\d\d)\s*ea/i)?.[1] || null; }
    if (/member pric/i.test(`${i.pre_price_text} ${i.sale_story}`)) o.member = true;
  }
  for (const o of offers) if (!want.includes(o)) delete o.view;
  return { flyer, offers };
}
// Put the fresh flyers together. Any flyer we already had that is still running but didn't come through this time is kept.
// Stores reissue a flyer with corrected dates, so sharing either end counts as the same flyer.
export function combine(fresh, old, today) {
  const parts = [...fresh];
  (old?.flyers || []).forEach((f, n) => {
    const covered = fresh.some(({ flyer: x }) => x.store === f.store && (x.from === f.from || x.to === f.to || (x.from <= f.from && x.to >= f.to)));
    if (f.to >= today && !covered) parts.push({ flyer: f, offers: old.offers.filter(o => o.flyer === n), kept: true });
  });
  return { flyers: parts.map(p => p.flyer), offers: parts.flatMap((p, flyer) => p.offers.map(o => ({ ...o, flyer }))), kept: parts.filter(p => p.kept).map(p => p.flyer) };
}
async function main() {
  const warn = m => console.log(`::warning::${m}`), list = await get('flyers'), all = list.flyers || list;
  const chosen = all.filter(f => MERCHANT[f.merchant] && (/weekly/i.test(f.name) || /^flyer$/i.test(f.name.trim())));
  // Each flyer stands alone: a store that is missing or broken never holds up the others. The app says who was left out.
  for (const m of Object.keys(MERCHANT)) if (!chosen.some(f => f.merchant === m)) warn(`No weekly flyer found for ${m}`);
  const fresh = [];
  for (const f of chosen) try { fresh.push(await loadFlyer(f)); } catch (e) { warn(`${f.merchant} flyer skipped (${f.name}): ${e.message}`); }
  if (new Set(fresh.map(p => p.flyer.store)).size < 2) throw new Error('Fewer than two stores came through: the feed may have changed');
  if (fresh.flatMap(p => p.offers).filter(o => o.price).length < 100) throw new Error('Too few prices: the feed may have changed');
  const file = new URL('../app/data/flyers.json', import.meta.url), old = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
  const { flyers, offers, kept } = combine(fresh, old, new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }));
  for (const f of kept) warn(`Kept the earlier copy of the ${f.store} flyer, ${f.from} to ${f.to}`);
  await writeFile(file, JSON.stringify({ updated: new Date().toISOString(), flyers, offers }));
  console.log(flyers.map(f => `${f.store} ${f.from} to ${f.to}`).join('\n'), `\n${offers.length} offers`);
}
if (process.argv[1]?.endsWith('fetch-flyers.mjs')) main().catch(e => { console.error(e.message); process.exit(1); });
