export const STORES = {
  nofrills: { name: 'No Frills', matches: true, loblaw: true },
  walmart: { name: 'Walmart', matches: false },
  superstore: { name: 'Superstore', matches: true, loblaw: true },
  zehrs: { name: 'Zehrs', matches: false, loblaw: true },
  sobeys: { name: 'Sobeys', matches: false },
};
const SIZE = /(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?(?:\s*[\/-]\s*\d+(?:\.\d+)?)*)\s*(kg|g|ml|l|lb|oz)\b/i;
const MULT = { kg: 1000, g: 1, l: 1000, ml: 1, lb: 453.6, oz: 28.35 };
const nums = (t, pick) => pick(...t.split(/[\/-]/).map(Number));

// Size of one pack in the item's own unit, or null when the flyer doesn't say. A range like 1-2 kg gives the biggest unless told otherwise.
export function packSize(text, kind, pick = Math.max) {
  if (kind === 'ct') {
    const m = text.match(/(?:pkg|pack) of (\d+)/i) || text.match(/\b(\d+)\s*['’]?s\b/i) || text.match(/\b(\d+)[\s-]*(?:pack|pk|ct)\b/i);
    return m ? +m[1] : null;
  }
  const m = text.match(SIZE);
  if (!m) return null;
  const u = m[3].toLowerCase();
  if ((kind === 'ml') !== (u === 'ml' || u === 'l')) return null;
  return (m[1] ? +m[1] : 1) * nums(m[2], pick) * MULT[u];
}

const words = n => n.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2).map(w => w.replace(/(ies|es|s)$/, ''));

export function matchType(item, offer) {
  const n = offer.name.replace(/[®™]/g, ''), all = n + ' ' + (offer.desc || '');
  if (item.not && new RegExp(item.not, 'i').test(n)) return null;
  if (item.need && !new RegExp(item.need, 'i').test(all)) return null;
  if (item.match) {
    let m = n.match(new RegExp(item.match, 'i'));
    if (m) return { swap: false, after: n.slice(m.index), all };
    m = item.swap && n.match(new RegExp(item.swap, 'i'));
    return m ? { swap: true, after: n.slice(m.index), all } : null;
  }
  // Items typed in by hand: every word must appear. Always shown as "check it".
  const w = words(item.name);
  return w.length && w.every(x => n.toLowerCase().includes(x)) ? { swap: true, after: n, all } : null;
}

// "2 for $10" only applies to full sets; the rest are at the single price.
const multiCost = (n, { price, multi: m, each }) => m ? Math.floor(n / m) * price + (n % m) * (each || price / m) : n * price;

export function priceOffer(item, offer) {
  const m = matchType(item, offer);
  if (!m) return null;
  const base = { offer, swap: m.swap, check: item.check && !new RegExp(item.check[0], 'i').test(m.all) ? item.check[1] : '' };
  if (offer.price == null) return { ...base, cost: null };
  if (offer.per) {
    if (item.kind !== 'g') return null;
    return { ...base, cost: round(offer.price * item.qty * item.amount / (offer.per === 'lb' ? 453.6 : 100)), packs: null };
  }
  const size = item.kind ? packSize(m.after, item.kind) ?? packSize(m.all, item.kind) : null;
  const packs = size ? Math.max(1, Math.round(item.qty * item.amount / size)) : item.qty;
  return { ...base, cost: round(multiCost(packs, offer)), packs, sizeUnknown: !size && item.amount !== 1,
    least: size ? packSize(m.after, item.kind, Math.min) ?? packSize(m.all, item.kind, Math.min) : null };
}
// Another chain's own brand can't be matched. The Loblaw stores share theirs.
const LOBLAW = /\bpc\b[®™ ]|president.{0,2}s choice|no name|farmer.{0,2}s market|life at home/i, HOUSE = { walmart: /great value|your fresh market|equate|our finest/i, sobeys: /compliments|panache/i };
const houseBrand = (o, at) => STORES[o.store].loblaw ? !STORES[at].loblaw && LOBLAW.test(o.offer.name) : !!HOUSE[o.store]?.test(o.offer.name);
export const round = n => Math.round(n * 100) / 100;
// They have PC Optimum and no other card. Elsewhere, a members-only ad counts at the price printed for everyone else, or not at all.
const theirs = o => {
  if (!o.member || STORES[o.store].loblaw) return [o];
  const full = +(o.note || '').match(/(\d+\.\d\d)\s*without/i)?.[1];
  return full ? [{ ...o, price: full, member: false, off: 0, pct: 0, story: '', note: '' }] : [];
};
export const activeOffers = (data, day) => data.offers.filter(o => o.from <= day && day <= o.to).flatMap(theirs);
export const storesWithFlyer = (data, day) => Object.keys(STORES).filter(s => data.flyers.some(f => f.store === s && f.from <= day && day <= f.to));

// Regular price: yours for this store > average of yours elsewhere > placeholder.
export function regular(item, store, prices) {
  const p = prices[item.id] || {};
  if (p[store] > 0) return { each: p[store], source: 'yours' };
  const o = Object.values(p).filter(v => v > 0);
  if (o.length) return { each: o.reduce((a, b) => a + b) / o.length, source: 'estimate' };
  return item.typical > 0 ? { each: item.typical, source: 'placeholder' } : null;
}

// "Get PC Optimum 1,000 pts when you buy 2" -> "1,000 pts". Null when the ad isn't about points.
export const pointsIn = (story = '') => { const m = story.match(/([\d,]+)\s*(?:pc optimum\s*|scene\+\s*)?(?:pts|points)\b/i); return m ? `${m[1]} pts` : null; };

export function compare(items, prices, data, day) {
  const offers = activeOffers(data, day), ids = storesWithFlyer(data, day), best = {}, unpriced = [];
  const list = items.filter(i => i.on !== false && i.qty > 0);
  const rows = Object.fromEntries(ids.map(s => [s, []]));
  for (const item of list) {
    best[item.id] = {};
    if (!regular(item, '', prices)) { unpriced.push(item); }
    for (const s of ids) {
      const all = offers.filter(o => o.store === s).map(o => priceOffer(item, o)).filter(Boolean);
      const priced = all.filter(o => o.cost != null).sort((a, b) => a.swap - b.swap || a.cost - b.cost);
      best[item.id][s] = priced[0];
      const reg = regular(item, s, prices);
      if (!reg) continue;
      const full = round(reg.each * item.qty);
      // Only cheaper than usual counts as a sale, so a store is never punished for advertising an item.
      const use = priced.filter(o => o.cost < full).sort((a, b) => a.cost - b.cost)[0];
      // A bigger pack costs more today but less per unit. Shown as a tip, never counted in totals.
      const now = use ? use.cost : full, need = item.qty * item.amount;
      const bulk = priced.filter(o => o !== use && !o.swap && o.cost > now && o.least >= need * 1.25).map(o => ({ ...o, each: round(o.cost / o.least * item.amount), usual: round(now / item.qty) }))
        .filter(o => o.each <= o.usual * 0.9).sort((a, b) => a.each - b.each)[0];
      rows[s].push({ item, bulk, cost: use ? use.cost : full, saved: use ? round(Math.max(0, full - use.cost)) : 0,
        deal: use, base: reg.source, source: use ? 'sale' : reg.source });
    }
  }
  const stores = ids.map(s => {
    const r = rows[s], total = round(r.reduce((a, x) => a + x.cost, 0)), saved = round(r.reduce((a, x) => a + x.saved, 0));
    // Ads from every other store. `matches` only says whether this store is known to honour them.
    const match = r.flatMap(x => {
      const c = ids.filter(o => o !== s && best[x.item.id][o]).map(o => ({ ...best[x.item.id][o], store: o }))
        .filter(o => !o.swap && !o.offer.member && x.cost - o.cost >= 0.25 && !houseBrand(o, s))
        // Same-owner flyers may not count as a competitor, and an unknown size or variety can't be proven identical.
        .map(o => ({ ...o, iffy: STORES[s].loblaw && STORES[o.store].loblaw ? 'same owner' : o.sizeUnknown ? 'size not in flyer' : o.check ? 'kind not in flyer' : '' }))
        .sort((a, b) => !!a.iffy - !!b.iffy || a.cost - b.cost)[0];
      return c ? [{ item: x.item, ...c, gain: round(x.cost - c.cost), sure: x.source === 'sale' || x.source === 'yours' }] : [];
    }).sort((a, b) => !!a.iffy - !!b.iffy || b.gain - a.gain);
    // Items typed in by hand have no usual price to compare with, so just report the ad.
    // Read straight from the flyers, because per-pound ads can't be priced for an item with no weight.
    const own = unpriced.flatMap(item => { const o = offers.filter(o => o.store === s && o.price && matchType(item, o)).sort((a, b) => a.price - b.price)[0]; return o ? [{ item, offer: o }] : []; });
    // The family only collects PC Optimum, so points count at the Loblaw stores alone.
    // Loyalty points on anything on the list, whether or not the ad also has a price. Other wording is only worth showing when there's no price.
    const points = list.flatMap(item => { const seen = new Set(); return offers.filter(o => o.store === s && o.story).flatMap(offer => {
      const pts = pointsIn(offer.story);
      if (pts && !STORES[s].loblaw) return [];
      const m = (pts || !offer.price) && matchType(item, offer);
      if (!m || seen.has(offer.name)) return [];
      seen.add(offer.name);
      return [{ item, offer, pts, check: m.swap && item.match ? 'substitute' : item.check && !new RegExp(item.check[0], 'i').test(m.all) ? item.check[1] : '' }];
    }); });
    return { id: s, ...STORES[s], rows: r, own, points, total, saved, without: round(total + saved), match, matchGain: round(match.reduce((a, m) => a + (m.iffy ? 0 : m.gain), 0)),
      count: k => r.filter(x => x.source === k).length };
  }).sort((a, b) => a.total - b.total);
  return { stores, unpriced, missing: Object.keys(STORES).filter(s => !ids.includes(s)) };
}
