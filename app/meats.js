// "What meat is on sale?": every meat in the flyers, compared by the pound.
import { STAPLES } from './staples.js';
import { packSize, matchType, activeOffers } from './engine.js';
const JUNK = 'breaded|battered|nugget|\\bstrips? or bites|popcorn|burgers?\\b|patties|meatball|beyond|plant.based|cat food|\\bdogs?\\b|litter|treats|soup|broth|noodle|pizza|lasagna|\\bpasta|chips|\\bsticks|spring roll|potsticker|biscuit|pastr|appetizer|wellington|\\bpâté|seasoning|bouillon|\\bcanned|clover leaf|gold seal|corned|jerky|coffee|roast (&|and) ground|peanut|seaweed|chestnut|cashew|seeds|buckwheat';
const item = (id, group, x = {}) => { const s = STAPLES.find(i => i.id === id); return { ...s, group, usual: perLb(s), ...x, not: [s.not, x.not, JUNK].filter(Boolean).join('|') }; };
// What a pound usually costs. The list items use the list's own usual price, so every screen agrees.
const LB = 453.6, perLb = s => s.typical / s.amount * LB;
// The ones the family plans dinners around, in their order. Each is also an item on the list.
export const MEATS = [
  item('breast', 'chicken'), item('thighs', 'chicken', { need: '', not: 'drumstick', check: ['boneless.*skinless|skinless.*boneless', 'check they’re boneless and skinless'] }), item('drumsticks', 'chicken'),
  item('leanbeef', 'beef'), item('beef', 'beef'), item('salmon', 'fish'), item('fish', 'fish'), item('shrimp', 'fish'),
];
// Anything else worth planning around. Names double as list items, so every word should appear in the ads.
const cut = (group, name, match, not = '', x = {}) => ({ id: name, name, group, match, ...x, not: [not, JUNK, 'smoked|cooked|marinated|kabob|souvlaki|soulvaki'].filter(Boolean).join('|') });
export const OTHERS = [
  cut('pork', 'Pork tenderloin', 'pork tenderloin'), cut('pork', 'Pork ribs', 'pork (loin )?(back |side )?ribs'), cut('pork', 'Pork chops', 'pork (loin |sirloin |rib )*chops'),
  cut('pork', 'Pork roast', 'pork (shoulder|loin|sirloin|picnic|leg|butt)?[ a-z]*roasts?\\b', 'flavours'), cut('chicken', 'Chicken legs', 'chicken legs?\\b'), cut('chicken', 'Whole chicken', 'whole (fryer |roasting |young )?chickens?'),
  cut('chicken', 'Ground chicken', 'ground chicken'), cut('chicken', 'Whole turkey', '(whole|frozen|young|butterball) turkeys?\\b', 'bacon|breast'), cut('beef', 'Stewing beef', 'stewing beef|beef stewing'),
  cut('beef', 'Steak', '\\bsteaks?\\b', 'tuna|basa|ham |salmon|fish|cod|seaquest|sauce|knife|pork', { every: true }), cut('beef', 'Beef roast', '(beef|sirloin|rib|blade|round|striploin)[ a-z]* roasts?\\b', 'pork|deli'),
];
export const MEAT_GROUPS = { chicken: 'Chicken & turkey', pork: 'Pork', beef: 'Beef & steak', fish: 'Fish & seafood' };
// What an ad saves. The store's own printed saving comes first ("SAVE UP TO $1.79 LB"). Without one, compare with the list's usual price,
// marked "about" because that price is a rough guess. Null when neither says, or when the ad may be for something else or another size.
export function saving({ price, per, off, pct, story = '' }, usual, lb, check) {
  if (/save|member price/i.test(story)) { off ||= +story.match(/\$\s*(\d+(?:\.\d+)?)/)?.[1] || 0; pct ||= +story.match(/(\d+)\s*%/)?.[1] || 0; }
  if (off || pct) return { save: off || 0, pct: Math.round(pct || off / (price + off) * 100), perLb: per === 'lb', upTo: /up to/i.test(story) };
  if (!usual || !lb || check || lb.each > usual * 0.97) return null;
  return { save: usual - lb.each, pct: Math.round((1 - lb.each / usual) * 100), perLb: true, upTo: !!lb.upTo, about: true };
}
// What a pound costs, or null when the flyer doesn't give enough to know.
export function perPound(offer, after) {
  if (offer.price == null) return null;
  if (offer.per) return { each: offer.per === 'lb' ? offer.price : offer.price * LB / 100 };
  // The size printed after the name belongs to it. A range uses the smaller size, so a price never looks better than it is.
  const text = packSize(after, 'g') ? after : `${offer.name} ${offer.desc || ''}`, size = packSize(text, 'g', Math.min);
  if (!size) return null;
  const lead = text.slice(0, text.search(/\d+(\.\d+)?([\/-]\d+(\.\d+)?)?\s*(kg|g|lb|oz)\b/i));
  return { each: offer.price / (offer.multi || 1) / size * LB, upTo: /up to\s*$/i.test(lead), shared: /\bor\b/i.test(lead) };
}
// Best ad per store for one meat, cheapest pound first. Ads with no weight go last.
function ads(meat, offers) {
  const best = {};
  for (const offer of offers) {
    if (!offer.price) continue;
    const m = matchType(meat, offer); if (!m) continue;
    const lb = perPound(offer, m.after), x = { offer, lb, check: [meat.check && !new RegExp(meat.check[0], 'i').test(m.all) && meat.check[1], lb?.shared && 'check the size'].filter(Boolean).join(', ') };
    const key = meat.every ? offer.name + offer.store : offer.store, old = best[key];
    const gap = (lb?.each ?? 1e9) - (old?.lb?.each ?? 1e9);
    if (!old || gap < 0 || (gap === 0 && old.check && !x.check)) best[key] = x; // same price: the ad with nothing to check
  }
  return Object.values(best).map(x => ({ ...x, deal: saving(x.offer, meat.usual, x.lb, x.check) })).sort((a, b) => (a.lb?.each ?? 1e9) - (b.lb?.each ?? 1e9));
}
const top = x => Math.max(0, ...x.ads.map(a => a.deal?.pct || 0));
export function meatDeals(data, day) {
  const offers = activeOffers(data, day), mine = MEATS.map(meat => ({ meat, ads: ads(meat, offers) })), wins = {};
  // Only meats at two or more stores say anything about who is cheaper. A tie counts for every store in it.
  const contested = mine.filter(x => x.ads.filter(a => a.lb).length > 1);
  for (const { ads: l } of contested) for (const a of l) if (a.lb && a.lb.each - l[0].lb.each < 0.01) wins[a.offer.store] = (wins[a.offer.store] || 0) + 1;
  const all = [...mine, ...OTHERS.map(meat => ({ meat, ads: ads(meat, offers).filter(a => a.lb) }))].filter(x => x.ads.length);
  return { contested: contested.length, none: mine.filter(x => !x.ads.length).map(x => x.meat), wins: Object.entries(wins).sort((a, b) => b[1] - a[1]),
    // Biggest saving first within each kind of meat.
    groups: Object.entries(MEAT_GROUPS).map(([id, name]) => ({ id, name, meats: all.filter(x => x.meat.group === id).sort((a, b) => top(b) - top(a)) })).filter(g => g.meats.length) };
}
// A cut added from the meat screen uses the same rules on every screen, so "Steak" never finds a fish steak.
export const cutRules = name => { const c = OTHERS.find(o => o.name.toLowerCase() === name.toLowerCase()); return c && { match: c.match, not: c.not }; };
export const isMeat = offer => MEATS.some(m => matchType({ ...m, need: '' }, offer)) || OTHERS.some(m => matchType(m, offer));
