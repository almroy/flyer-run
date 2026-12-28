// Pulls the weekly flyers for each store and writes app/data/flyers.json.
// Uses an unofficial Flipp feed. If anything looks wrong it exits non-zero and leaves the old file alone.
import { writeFile } from 'node:fs/promises';
import { STAPLES } from '../app/staples.js';
import { matchType } from '../app/engine.js';
const POSTAL = process.env.POSTAL_CODE || 'L2M1A1', API = 'https://backflipp.wishabi.com/flipp';
const MERCHANT = { 'No Frills': 'nofrills', Walmart: 'walmart', 'Real Canadian Superstore': 'superstore', Zehrs: 'zehrs' };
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
  const y = +f.valid_from.slice(0, 4);
  return { from: `${y}-${d[0]}`, to: `${d[1] < d[0] ? y + 1 : y}-${d[1]}` };
}
async function main() {
  const list = await get('flyers'), all = list.flyers || list;
  const chosen = all.filter(f => MERCHANT[f.merchant] && (/weekly/i.test(f.name) || /^flyer$/i.test(f.name.trim())));
  const missing = Object.keys(MERCHANT).filter(m => !chosen.some(f => f.merchant === m));
  // One missing store shouldn't hold up the rest: the app says who was left out.
  if (missing.length) console.log(`::warning::No weekly flyer found for: ${missing.join(', ')}`);
  if (missing.length > Object.keys(MERCHANT).length - 2) throw new Error('Fewer than two stores have a flyer');
  const flyers = [], offers = [];
  for (const f of chosen) {
    const d = await get(`flyers/${f.id}`), items = d.items || d, store = MERCHANT[f.merchant], dates = flyerDates(f), seen = new Set();
    if (!Array.isArray(items) || items.length < 20) throw new Error(`${f.merchant} flyer looks empty`);
    flyers.push({ store, name: f.name, ...dates });
    for (const i of items) {
      const key = `${(i.name || '').toLowerCase()}|${i.price}`;
      if (!i.name || seen.has(key)) continue;
      seen.add(key);
      offers.push({ id: i.id, store, name: i.name, price: Number(i.price) || null, from: dates.from,
        to: i.valid_to && i.valid_to < f.valid_to ? day(i.valid_to) : dates.to, img: i.cutout_image_url || null });
    }
  }
  // Sizes, per-pound pricing and member prices only exist on the detail record. Fetch it for list items only.
  const loose = STAPLES.map(({ need, ...s }) => s), want = offers.filter(o => loose.some(s => matchType(s, o)));
  for (const o of want) {
    const r = await get(`items/${o.id}`), i = r.item || r;
    o.price = Number(i.current_price) || null;
    o.desc = i.description || ''; o.story = i.sale_story || ''; o.note = i.disclaimer_text || '';
    if (/\blb\b/i.test(i.price_text || '')) o.per = 'lb';
    if (/member price/i.test(`${i.pre_price_text} ${i.sale_story}`)) o.member = true;
  }
  if (offers.filter(o => o.price).length < 100) throw new Error('Too few prices: the feed may have changed');
  await writeFile(new URL('../app/data/flyers.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), flyers, offers }));
  console.log(flyers, `${offers.length} offers, ${want.length} checked in detail`);
}
if (process.argv[1]?.endsWith('fetch-flyers.mjs')) main().catch(e => { console.error(e.message); process.exit(1); });
