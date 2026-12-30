// "What meat is on sale?": every meat in the flyers, compared by the pound.
import { STAPLES } from './staples.js';
import { packSize, matchType, activeOffers } from './engine.js';
const JUNK = 'breaded|battered|nugget|\\bstrips? or bites|popcorn|burgers?\\b|patties|meatball|beyond|plant.based|cat food|\\bdogs?\\b|litter|treats|soup|broth|noodle|pizza|lasagna|\\bpasta|chips|\\bsticks|spring roll|potsticker|biscuit|pastr|appetizer|wellington|\\bpâté|seasoning|bouillon|\\bcanned|clover leaf|gold seal|corned|jerky|coffee|roast (&|and) ground|peanut|seaweed|chestnut|cashew|seeds|buckwheat';
const item = (id, x = {}) => { const s = STAPLES.find(i => i.id === id); return { ...s, ...x, not: [s.not, x.not, JUNK].filter(Boolean).join('|') }; };
// The ones the family plans dinners around, in their order. Each is also an item on the list.
export const MEATS = [
  item('breast'), item('thighs', { need: '', not: 'drumstick', check: ['boneless.*skinless|skinless.*boneless', 'check they’re boneless and skinless'] }), item('drumsticks'),
  item('leanbeef'), item('beef'), item('fish'), item('shrimp'), item('salmon'),
];
// Anything else worth planning around. Names double as list items, so every word should appear in the ads.
const cut = (name, match, not = '') => ({ id: name, name, match, not: [not, JUNK, 'smoked|cooked|marinated|kabob|souvlaki|soulvaki'].filter(Boolean).join('|') });
export const OTHERS = [
  cut('Pork tenderloin', 'pork tenderloin'), cut('Pork ribs', 'pork (loin )?(back |side )?ribs'), cut('Pork chops', 'pork (loin |sirloin |rib )*chops'),
  cut('Pork roast', 'pork (shoulder|loin|sirloin|picnic|leg|butt)?[ a-z]*roasts?\\b', 'flavours'), cut('Chicken legs', 'chicken legs?\\b'), cut('Whole chicken', 'whole (fryer |roasting |young )?chickens?'),
  cut('Ground chicken', 'ground chicken'), cut('Whole turkey', '(whole|frozen|young|butterball) turkeys?\\b', 'bacon|breast'), cut('Stewing beef', 'stewing beef|beef stewing'),
  cut('Steak', '\\bsteaks?\\b', 'tuna|basa|ham |salmon|fish|cod|seaquest|sauce|knife|pork|roast'), cut('Beef roast', '(beef|sirloin|rib|blade|round|striploin)[ a-z]* roasts?\\b', 'pork|deli'),
];
const LB = 453.6;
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
    const old = best[offer.store];
    const gap = (lb?.each ?? 1e9) - (old?.lb?.each ?? 1e9);
    if (!old || gap < 0 || (gap === 0 && old.check && !x.check)) best[offer.store] = x; // same price: the ad with nothing to check
  }
  return Object.values(best).sort((a, b) => (a.lb?.each ?? 1e9) - (b.lb?.each ?? 1e9));
}
export function meatDeals(data, day) {
  const offers = activeOffers(data, day), all = MEATS.map(meat => ({ meat, ads: ads(meat, offers) })), wins = {};
  // Only meats at two or more stores say anything about who is cheaper. A tie counts for every store in it.
  const contested = all.filter(x => x.ads.filter(a => a.lb).length > 1);
  for (const { ads: l } of contested) for (const a of l) if (a.lb && a.lb.each - l[0].lb.each < 0.01) wins[a.offer.store] = (wins[a.offer.store] || 0) + 1;
  return { contested: contested.length, meats: all.filter(x => x.ads.length), none: all.filter(x => !x.ads.length).map(x => x.meat), wins: Object.entries(wins).sort((a, b) => b[1] - a[1]),
    others: OTHERS.map(meat => ({ meat, ads: ads(meat, offers).filter(a => a.lb).slice(0, 2) })).filter(x => x.ads.length).sort((a, b) => a.ads[0].lb.each - b.ads[0].lb.each).slice(0, 6) };
}
export const isMeat = offer => MEATS.some(m => matchType({ ...m, need: '' }, offer)) || OTHERS.some(m => matchType(m, offer));
