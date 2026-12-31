import test from 'node:test';
import assert from 'node:assert/strict';
import { packSize, priceOffer, compare, pointsIn, activeOffers } from '../app/engine.js';
import { flyerDates, viewOf, fullName, combine } from '../scripts/fetch-flyers.mjs';
import { STAPLES, GROUPS } from '../app/staples.js';
import { meatDeals, saving, cutRules } from '../app/meats.js';
import { kgSays } from '../scripts/fetch-flyers.mjs';
const item = id => STAPLES.find(s => s.id === id), D = '2026-12-28';
const O = (store, name, price, x = {}) => ({ store, name, price, from: '2026-12-25', to: '2026-12-30', ...x });
const data = offers => ({ offers, flyers: ['nofrills', 'walmart', 'superstore', 'zehrs', 'sobeys'].map(store => ({ store, from: '2026-12-25', to: '2026-12-30' })) });
test('pack sizes from real flyer names', () => {
  for (const [t, k, v] of [["EGGS, 30's", 'ct', 30], ['EGGS, 12 PACK', 'ct', 12], ['GREEN PEPPERS, PKG OF 4', 'ct', 4], ['BEEF, 2x450 g', 'g', 900], ['BARS, 300/400 G', 'g', 400], ['MILK, 1.89 L', 'ml', 1890], ['ORANGES, 3 LB BAG', 'g', 1360.8], ['BLACKBERRIES', 'g', null], ['MILK 2 L', 'g', null]]) { const g = packSize(t, k); assert.ok(g === v || Math.abs(g - v) < 0.01, `${t}: ${g}`); }
});
test('matches the right products and rejects lookalikes', () => {
  assert.equal(priceOffer(item('eggs'), O('walmart', 'Kinder Surprise chocolate eggs', 6.77)), null);
  assert.equal(priceOffer(item('butter'), O('nofrills', 'KRAFT PEANUT BUTTER, 1 KG', 5.97)), null);
  assert.equal(priceOffer(item('beef'), O('nofrills', 'LEAN GROUND BEEF, 2x450 g', 8.88)), null);
  assert.equal(priceOffer(item('beef'), O('nofrills', 'LEAN GROUND BEEF, 2x450 g', 8.88, { desc: 'grass fed' })).cost, 8.88);
  assert.equal(priceOffer(item('strings'), O('nofrills', 'BLACK DIAMOND CHEESTRINGS OR SNACKS, 252/336 G', 6.5)).cost, 6.5);
  assert.equal(priceOffer(item('cucumber'), O('superstore', "ENGLISH CUCUMBERS, 3'S", 4.5)).cost, 4.5);
  assert.equal(priceOffer(item('cucumber'), O('walmart', 'Seedless cucumbers', 1.44)).cost, 2.88);
});
test('every item with no sale costs the same everywhere on placeholders', () => {
  const r = compare(STAPLES, {}, data([]), D);
  assert.equal(new Set(r.stores.map(s => s.total)).size, 1); assert.equal(r.stores[0].saved, 0);
});
test('totals add up, dear flyer prices are ignored, your prices win over guesses', () => {
  const r = compare([item('butter'), item('eggs')], { eggs: { walmart: 4 } }, data([O('walmart', 'Butter 454 g', 4.97), O('nofrills', 'Eggs 12 pack', 6.5)]), D);
  const w = r.stores.find(s => s.id === 'walmart'), n = r.stores.find(s => s.id === 'nofrills');
  assert.equal(w.total, 8.97); assert.equal(w.saved, 1.03); assert.equal(w.without, 10);
  assert.equal(n.total, 10); assert.equal(n.rows[1].source, 'estimate');
});
test('price matching skips house brands', () => {
  const r = compare([item('marble'), item('butter')], {}, data([O('walmart', 'Black Diamond cheese block 400 g', 4.92), O('walmart', 'Great Value butter 454 g', 4), O('nofrills', 'BUTTER 454 G', 3)]), D);
  assert.deepEqual(r.stores.find(s => s.id === 'nofrills').match.map(m => m.item.id), ['marble']);
  assert.deepEqual(r.stores.find(s => s.id === 'walmart').match.map(m => [m.item.id, m.store, m.iffy]), [['butter', 'nofrills', '']]);
});
test('expired flyers are reported, not used', () => {
  const r = compare([item('butter')], {}, data([O('walmart', 'Butter 454 g', 1)]), '2027-01-03');
  assert.equal(r.missing.length, 5); assert.equal(r.stores.length, 0);
});
test('flyer dates cross the new year', () => assert.deepEqual(flyerDates({ name: 'Weekly Flyer - Valid Thursday, December 31 - Wednesday, January 6', valid_from: '2026-12-31T00:00', valid_to: '2027-01-06T00:00' }), { from: '2026-12-31', to: '2027-01-06' }));
test('every staple is in exactly one section', () => assert.deepEqual(Object.values(GROUPS).join(' ').split(' ').sort(), STAPLES.map(s => s.id).sort()));
test('a sale row still records that its regular price was a guess', () => { const r = compare([item('butter')], {}, data([O('walmart', 'Butter 454 g', 4)]), D).stores[0].rows[0]; assert.equal(r.source, 'sale'); assert.equal(r.base, 'placeholder'); });
test('a store without a flyer that day is left out, the rest still compare', () => {
  const d = data([O('walmart', 'Butter 454 g', 4)]); d.flyers = d.flyers.filter(f => f.store !== 'zehrs');
  const r = compare([item('butter')], {}, d, D);
  assert.deepEqual(r.missing, ['zehrs']); assert.equal(r.stores.length, 4); assert.equal(r.stores[0].id, 'walmart');
});
test('sister-store and unsized ads are marked doubtful and not counted', () => {
  const r = compare([item('marble'), item('blueb')], {}, data([O('superstore', 'Cracker cheese block 400 g', 3), O('walmart', 'Blueberries', 3)]), D).stores.find(s => s.id === 'nofrills');
  assert.deepEqual(r.match.map(m => m.iffy).sort(), ['same owner', 'size not in flyer']); assert.equal(r.matchGain, 0);
});
test('flyer view stays on its own page and contains the item', () => {
  const v = viewOf({ left: 20, right: 300, top: -10, bottom: -200 }, [{ left: 0, right: 1560, top: 0, bottom: -4096 }]);
  assert.deepEqual([v.x, v.y, v.w, v.h], [0, 0, 760, 620]); assert.deepEqual(v.item, [20, 10, 280, 190]);
});
test('2 for $10 is not $10 each', () => {
  const o = O('zehrs', 'Butter 454 g', 10, { multi: 2, each: 6.29 }), q = qty => priceOffer({ ...item('butter'), qty }, o).cost;
  assert.deepEqual([q(1), q(2), q(3)], [6.29, 10, 16.29]);
});
test('protein milk is any brand and any size', () => {
  const c = (name, price = 6) => priceOffer(item('protmilk'), O('walmart', name, price))?.cost;
  for (const n of ['fairlife 2% ultrafiltered milk, 1.5 L', 'NEILSON TRUTASTE, 4 L, LACTOSE FREE MILK, 2 L OR PROTEIN MILK, 1.89 L', 'Joyya 2 L', 'Natrel Plus 2%, 2 L', 'High protein lactose free milk', 'Natrel milk with 18 g protein, 2 L']) assert.equal(c(n), 6, n);
  assert.equal(c('Protein milk, 1 L', 3.5), 7); // two small cartons, so it can't look cheaper than it is
  for (const n of ['Premier Protein Shakes', 'Protein bars milk chocolate', 'Whole milk 4 L', 'NATREL Fine-filtered milk', 'Milk protein powder']) assert.equal(c(n), undefined, n);
});
test('yogurt, thighs and spaghetti: wrong kinds are rejected, silent ads get a reminder', () => {
  const p = (id, name, desc) => priceOffer(item(id), O('zehrs', name, 3, { desc }));
  assert.equal(p('libert', 'Liberté Greek yogurt 2%, 750 g'), null); assert.equal(p('libert', 'Liberté Greek yogurt 750 g', '10% M.F.'), null);
  assert.equal(p('libert', 'Liberté Greek plain yogurt 0% or 2%, 750 g').check, ''); assert.equal(p('libert', 'Liberté plain fat free Greek yogurt 750 g').check, '');
  assert.match(p('libert', 'LIBERTÉ GREEK YOGURT, 650-750 G').check, /0%/);
  assert.equal(p('thighs', 'BONELESS SKINLESS CHICKEN BREASTS OR THIGHS').check, ''); assert.match(p('thighs', 'Boneless chicken thighs').check, /skinless/);
  assert.equal(p('thighs', 'Chicken thighs, bone-in'), null); assert.equal(p('thighs', 'Chicken thighs'), null);
  assert.equal(p('spag', 'BARILLA PASTA, 340-410G OR CATELLI PASTA SAUCE, 860ML').cost, 6); assert.equal(p('spag', 'Italpasta spaghetti 900 g').check, '');
  for (const n of ['Catelli pasta sauce', 'Spaghetti squash', 'Gluten free spaghetti 340 g']) assert.equal(p('spag', n), null, n);
  assert.ok(p('gfspag', 'Gluten free spaghetti 340 g')); assert.equal(p('gfspag', 'Spaghetti 900 g'), null);
  assert.equal(p('buns', 'Gluten free hamburger buns'), null); assert.ok(p('gfbuns', 'PC® gluten free hamburger buns')); assert.ok(p('buns', "Hamburger or hot dog buns 8's"));
});
test('protein milk brands under the names they are sold by', () => {
  const p = name => priceOffer(item('protmilk'), O('walmart', name, 6));
  for (const n of ['Lactantia UltraPūr 2%, 1.5 L', 'LACTANTIA ULTRAPUR MILK, 1.5 L', 'Lactantia Ultra Pur', 'Natrel Plus 2% 2 L', 'NATREL 2% PLUS PROTEIN, 2 L', 'Neilson 2% ultrafiltered partly skimmed milk, 1 L', 'Neilson protein milk', 'Dairyland ultra-filtered skim milk', 'JOYYA', 'fairlife® milk, 1.5 L', 'PC® high protein milk']) assert.ok(p(n), n);
  for (const n of ['Lactantia PūrFiltre milk, 2 L', 'Lactantia butter 454 g', 'Neilson TruTaste milk, 4 L', 'Natrel lactose free', 'fairlife Core Power shake', 'Tide Ultra pure clean']) assert.equal(p(n), null, n);
});
test('bigger packs with a better unit price are a tip, not part of the total', () => {
  const row = (id, name, price, x) => compare([item(id)], {}, data([O('nofrills', name, price, x)]), D).stores.find(s => s.id === 'nofrills').rows[0];
  const e = row('eggs', "NO NAME MEDIUM WHITE EGGS, 30's", 6.98);
  assert.equal(e.bulk.each, 2.79); assert.equal(e.bulk.usual, 4.5); assert.equal(e.cost, 4.5); assert.equal(e.saved, 0);
  assert.equal(row('kale', 'Frozen kale 1 kg', 6).bulk.each, 3);
  assert.equal(row('kale', 'Frozen kale 300 g', 2).cost, 4); // needs two, so no saving is claimed
  assert.equal(row('kale', 'Frozen kale 1 kg', 9).bulk, undefined); // bigger but not better
  assert.equal(row('kale', 'Frozen kale 500 g - 2 kg', 6).bulk, undefined); // may be the small one
  assert.equal(row('butter', 'Butter, 454 g', 4).bulk, undefined); // already a normal sale
});
test('potato patties: only the exact McCain product, never a substitute', () => {
  const p = (name, desc) => priceOffer(item('hashbrown'), O('walmart', name, 4, { desc }));
  assert.equal(p('McCain Breakfast Savoury Herb Potato Patties, 600 g').check, ''); assert.equal(p('McCAIN BREAKFAST POTATOES', 'Savoury Herb or hash browns').check, '');
  assert.match(p('McCAIN BREAKFAST POTATOES, 600 G').check, /Savoury Herb/);
  for (const n of ['Cavendish Farms hash brown patties or onion rings', 'McCain Superfries, 650 g', 'McCain hash brown patties 1.2 kg', 'Savoury herb potato patties', 'CAVENDISH FRIES, WEDGES, HASHBROWNS']) assert.equal(p(n), null, n);
  assert.match(p('McCain 9 Minute No Flip Potato Patties, 600 g').check, /Savoury Herb/); // the plain kind
  assert.equal(item('hashbrown').swap, undefined);
});
test('gluten-free buns: only the PC ones', () => {
  const p = name => priceOffer(item('gfbuns'), O('nofrills', name, 6));
  for (const n of ["PC® GLUTEN FREE HAMBURGER BUNS, 4'S", 'President’s Choice Gluten Free Hamburger Buns, 320 g', 'SCHAR BREAD OR PC® GLUTEN-FREE HAMBURGER OR HOT DOG BUNS']) { assert.equal(p(n).check, '', n); assert.equal(p(n).cost, 6, n); }
  assert.match(p('PC® GLUTEN FREE BREAD OR BUNS').check, /hamburger/);
  for (const n of ['Promise gluten free hamburger buns', 'Gluten free hamburger buns, 4 PC', 'PC® hamburger buns 8’s', 'PC® GLUTEN FREE HOT DOG BUNS', 'PC® GLUTEN FREE CINNAMON BUNS']) assert.equal(p(n), null, n);
});
test('snacks, condiments, bleach: right products only', () => {
  const p = (id, name, price = 1, desc) => priceOffer(item(id), O('zehrs', name, price, { desc }));
  const ok = [['yop15', 'YOPLAIT YOP 1.5% DRINKABLE YOGURT, 15 X 200 ML'], ['yop1', 'YOPLAIT YOP 1.5% DRINKABLE YOGURT, 200 ML'], ['gfsoy', 'Kikkoman gluten free soy sauce 296 mL'], ['mustard', "French's yellow mustard 400 ml"], ['salami', 'Mastro sliced Genoa salami 175 g'],
    ['fruitcup', 'Dole Fruit Bowls, fruit salad with extra cherries 4x107 mL'], ['libert', 'Liberté Greek 0% plain yogurt 750 g'], ['ketchup', "FRENCH'S MUSTARD OR KETCHUP, 1 L"], ['bleach', 'CLOROX BLEACH 2.4 L OR PINE-SOL CLEANER 1.41 L'], ['bleach', 'Clorox concentrated bleach 2.4 L'], ['jalapeno', 'JALAPEÑO PEPPERS'], ['lunchables', 'Schneiders Lunch Mate'], ['tide', 'Tide Powder Laundry Detergent']];
  for (const [id, n] of ok) { const r = p(id, n); assert.ok(r, n); assert.equal(r.check, '', n); assert.equal(r.cost, 1, n); }
  for (const [id, n] of [['yop1', 'YOP 12 X 200 ML'], ['yop15', 'YOP 12 X 200 ML'], ['gfsoy', 'Kikkoman soy sauce'], ['mustard', 'Heinz ketchup or mustard'], ['salami', 'Mastro Genoa salami'], ['fruitcup', 'Dole fruit bowls'], ['libert', 'Liberté yogurt tubs']].slice(1)) assert.ok(p(id, n).check, n);
  for (const [id, n] of [['yop1', 'YOP 12 X 200 ML'], ['yop15', 'YOP, 200 ML'], ['yop1', "YOPLAIT TUBES YOGURT, 8'S"], ['ketchup', 'Heinz ketchup 1 L'], ['ketchup', "French's mustard or Heinz ketchup"], ['mustard', 'Dijon mustard'], ['libert', 'Liberté Méditerranée yogurt tubs'], ['libert', 'Liberté Greek yogurt 2%'], ['bleach', 'Lysol toilet cleaner with bleach'], ['jalapeno', 'Jalapeño cheddar cheese bread'], ['lunchables', 'Lunchables'], ['salami', 'Salami chubs'], ['fruitcup', 'Dole salad kits']]) assert.equal(p(id, n), null, n);
});
test('Sobeys: brand joined to the name, own brand never matched, not a sister store', () => {
  assert.equal(fullName({ name: 'Butter', brand: 'Lactantia' }, '454 g product of Canada'), 'Lactantia Butter, 454 g'); assert.equal(fullName({ name: 'COMPLIMENTS Salsa', brand: 'Compliments' }), 'COMPLIMENTS Salsa');
  const f = fullName({ name: 'Parchment Paper', brand: 'COMPLIMENTS' }, '35 ft, Foil Wrap 25 ft or Plastic Wrap 30 m');
  for (const id of ['foil', 'saran']) assert.equal(priceOffer(item(id), O('sobeys', f, 2)).cost, 2);
  assert.match(priceOffer(item('marble'), O('sobeys', 'COMPLIMENTS Cheese, 400 g or Shreds 226-320 g selected', 4.77)).check, /marble/); assert.equal(priceOffer(item('libert'), O('sobeys', 'LIBERTÉ/YOPLAIT Méditerranée, 500 mL or Greek Yogurt 2-4 pk', 3.49)), null);
  assert.equal(priceOffer(item('salami'), O('sobeys', 'Genoa salami', 3, { per: '100 g' })).cost, 5.25);
  const m = n => compare([item('butter')], {}, data([O('sobeys', n, 3)]), D).stores.find(s => s.id === 'nofrills').match;
  assert.equal(m('Lactantia Butter 454 g')[0].iffy, ''); assert.equal(m('Compliments Butter 454 g').length, 0);
});
test('superfries: McCain only, with a crinkle cut reminder', () => {
  const p = n => priceOffer(item('superfries'), O('zehrs', n, 3));
  assert.equal(p('McCain Superfries Crinkle Cut, 650 g').check, ''); assert.match(p('McCAIN SUPERFRIES, 454-800 G').check, /Crinkle/);
  for (const n of ['Cavendish crinkle cut fries', 'McCain sweet potato fries', "McCAIN DEEP 'N DELICIOUS CAKE"]) assert.equal(p(n), null, n);
  assert.ok(!STAPLES.some(s => s.id === 'yogurt'));
});
test('carrots, onions, lettuce, filters, dressing: as the flyers word them', () => {
  const p = (id, n) => priceOffer(item(id), O('zehrs', n, 1));
  for (const [id, n] of [['babycarrot', 'FARMER’S MARKET™ MINI CARROTS, 907 G'], ['babycarrot', 'COMPLIMENTS Baby-Cut Carrots, 340 g'], ['babycarrot', 'MINI SEEDLESS CUCUMBERS OR DOLE COLOURFUL COLESLAW OR BABY PEELED CARROTS'], ['haven', 'HAVEN LETTUCES'], ['haven', 'Haven Greens Baby Spring Mix, 113 g'], ['whiteonion', 'WHITE ONIONS, 3 LB BAG'], ['whiteonion', 'White or yellow onions'],
    ['livelettuce', 'PC® LIVE LETTUCE TRIO'], ['crisponion', 'PRESIDENT’S CHOICE CRISPY ONIONS, 170 G'], ['filters', 'Melitta #4 cone coffee filters, 100 pack'], ['soy', 'KIKKOMAN SOY SAUCE, 591 ML'], ['krafgreek', 'Kraft Cucumber Greek Dressing & Marinade, 355 mL']]) assert.equal(p(id, n)?.check, '', n);
  for (const [id, n] of [['filters', 'Coffee filters 200s'], ['krafgreek', 'PURE J.L. KRAFT DRESSING, 355 ML'], ['krafgreek', 'Kraft Pure dressing'], ['livelettuce', 'PC® LIVING LETTUCE']]) assert.ok(p(id, n).check, n);
  for (const [id, n] of [['babycarrot', 'MINI CUCUMBERS, PKG OF 6, CARROTS OR YELLOW ONIONS, 3 LB BAG'], ['whiteonion', 'RED ONIONS'], ['whiteonion', 'White cheddar and onion chips'], ['livelettuce', 'Boston living lettuce'], ['haven', 'GOODLEAF Salad Greens, 113 g'], ['haven', 'Haven Greens Crunch Salad Kit'], ['crisponion', 'French’s crispy fried onions'], ['crisponion', 'PC® CRISPY ONION RINGS'], ['filters', 'HAUZ 5 Cup Coffee Maker, Reusable Filter'], ['soy', 'Kikkoman gluten free soy sauce'], ['krafgreek', 'Renee’s Greek dressing'], ['krafgreek', 'KRAFT SALAD DRESSING'], ['krafgreek', 'Kraft Greek Feta dressing, 425 mL']]) assert.equal(p(id, n), null, n);
  assert.equal(priceOffer(item('krafgreek'), O('walmart', 'Kraft salad dressing', 3.24, { desc: 'Each. 425 mL.' })), null); // this kind comes in 355 ml
  const m = compare([item('krafgreek')], {}, data([O('walmart', 'Kraft salad dressing, 355 ml', 3)]), D).stores.find(s => s.id === 'nofrills'); assert.equal(m.match[0].iffy, 'kind not in flyer'); assert.equal(m.matchGain, 0);
});
test('every store gets ads from all the others, except brands it cannot sell', () => {
  const r = compare([item('butter'), item('blackb'), item('bleach')], {}, data([O('nofrills', 'PC® BUTTER, 454 G', 3), O('sobeys', 'Blackberries, 170 g', 2), O('zehrs', 'CLOROX BLEACH 2.4 L', 3)]), D), m = id => r.stores.find(s => s.id === id).match.map(x => `${x.item.id}:${x.store}:${x.iffy}`).sort();
  assert.deepEqual(m('walmart'), ['blackb:sobeys:', 'bleach:zehrs:']); assert.deepEqual(m('sobeys'), ['bleach:zehrs:']);
  assert.deepEqual(m('superstore'), ['blackb:sobeys:', 'bleach:zehrs:same owner', 'butter:nofrills:same owner']); assert.deepEqual(m('zehrs'), ['blackb:sobeys:', 'butter:nofrills:same owner']);
});
test('items typed in by hand still show flyer ads, outside the totals', () => {
  const s = compare([item('butter'), { id: 'c1', name: 'Dill pickles', unit: 'each', qty: 1, typical: 0 }], {}, data([O('walmart', "Bick's dill pickles 1 L", 4)]), D).stores.find(s => s.id === 'walmart');
  assert.deepEqual(s.own.map(o => [o.item.id, o.offer.price]), [['c1', 4]]); assert.equal(s.total, 6);
});
test('a flyer that runs over New Year keeps the right years', async () => {
  const { flyerDates } = await import('../scripts/fetch-flyers.mjs');
  const f = (name, a, b) => flyerDates({ name, valid_from: a, valid_to: b });
  assert.deepEqual(f('Weekly Flyer - Valid Thursday, December 31 - Wednesday, January 06', '2027-01-01T00:00:00-05:00', '2027-01-06T23:59:59-05:00'), { from: '2026-12-31', to: '2027-01-06' });
  assert.deepEqual(f('Weekly Flyer - Valid Wednesday, December 30 - Wednesday, January 6', '2026-12-30T00:00:00-05:00', '2027-01-06T23:59:59-05:00'), { from: '2026-12-30', to: '2027-01-06' });
  assert.deepEqual(f('Weekly Flyer - Valid Friday, December 25 - Thursday, December 31', '2026-12-25T00:00:00-05:00', '2026-12-31T23:59:59-05:00'), { from: '2026-12-25', to: '2026-12-31' });
});
test('butter potatoes, margarine, mustard oil and sliced chicken are not deals', () => {
  for (const [id, n] of [['butter', 'BUTTER POTATOES GOLD, RUSSET OR RED, 5 LB BAG'], ['butter', "BECEL OR I CAN'T BELIEVE IT'S NOT BUTTER, 800 G MARGARINE OR STICKS, 454 G"], ['mustard', 'Dabur mustard oil.'], ['breast', 'PC® BLUE MENU® SLICED CHICKEN BREASTS, 400 G']]) assert.equal(priceOffer(item(id), O('zehrs', n, 5)), null, n);
  assert.equal(priceOffer(item('butter'), O('zehrs', 'LACTANTIA BUTTER, 454 G', 5)).cost, 5);
});
test('one broken flyer never costs another store, or a flyer that is still running', () => {
  const F = (store, from, to, name) => ({ flyer: { store, from, to }, offers: [{ store, name, price: 1, from, to }] });
  const old = combine([F('zehrs', '2026-12-30', '2027-01-06', 'old zehrs'), F('sobeys', '2026-12-25', '2026-12-31', 'old sobeys'), F('walmart', '2026-12-25', '2026-12-30', 'old walmart')], null, '2026-12-30');
  const r = combine([F('walmart', '2026-12-31', '2027-01-06', 'new walmart'), F('zehrs', '2026-12-30', '2027-01-06', 'new zehrs')], old, '2026-12-31');
  assert.deepEqual(r.offers.map(o => o.name).sort(), ['new walmart', 'new zehrs', 'old sobeys']); // walmart's old one has ended, zehrs came through fresh
  assert.deepEqual(r.kept.map(f => f.store), ['sobeys']);
  assert.equal(combine([F('zehrs', '2026-12-31', '2027-01-06', 'reissued')], old, '2026-12-31').offers.filter(o => o.store === 'zehrs').length, 1);
  for (const o of r.offers) assert.equal(r.flyers[o.flyer].store, o.store); // pictures still point at the right flyer
});
const meat = (id, ...offers) => { const r = meatDeals(data(offers), D); return r.groups.flatMap(g => g.meats).find(x => x.meat.id === id)?.ads || []; };
test('meat is compared by the pound', () => {
  const lb = (id, n, price, x) => { const a = meat(id, O('nofrills', n, price, x))[0]; return a?.lb && +a.lb.each.toFixed(2); };
  assert.equal(lb('breast', 'CHICKEN BREAST, 1.25 kg, $10 per package', 3.63, { per: 'lb' }), 3.63);
  assert.equal(lb('beef', 'GRASS FED LEAN GROUND BEEF, 2X450G', 16.5), 8.32);
  assert.equal(lb('salmon', 'FRESH ATLANTIC SALMON PORTIONS, 113 G', 4.5), 18.06);
  assert.equal(lb('shrimp', 'SEAQUEST® PACIFIC RAW WHITE SHRIMP, 16-20 per lb, frozen 300 g', 8), 12.1);
  assert.equal(lb('fish', 'SEAQUEST® WHOLE POMPANO, 800 G OR TILAPIA, 1.36 KG', 9), 3); // its own size, not the pompano's
  assert.equal(lb('fish', 'Basa Fillets', 4.98, { desc: '680 g - 715 g' }), 3.32); // the smaller size of a range
  assert.equal(lb('drumsticks', 'PC® CHICKEN THIGHS DRUMSTICKS, up to 870 g', 9), 4.69);
  assert.equal(meat('drumsticks', O('nofrills', 'PC® CHICKEN THIGHS DRUMSTICKS, up to 870 g', 9))[0].lb.upTo, true);
  assert.equal(meat('fish', O('zehrs', 'TILAPIA FILLETS', 9))[0].lb, null); // no weight: say so, never guess
});
test('meat lookalikes stay out', () => {
  for (const [id, n] of [['shrimp', 'Finute shrimp chips'], ['shrimp', 'COMPLIMENTS Cooked Shrimp in Ring with Sauce, 227 g'], ['fish', 'HIGH LINER BREADED OR BATTERED FISH, 350-700 G'], ['fish', 'POLLOCK FLAVOURED FLAKES, 227 G'], ['salmon', 'PC® SMOKED SALMON, 125/150 G'],
    ['leanbeef', 'LEAN GROUND BEEF & PORK BRICK, 450 g'], ['leanbeef', 'BEYOND MEAT PLANT-BASED BURGERS, LEAN GROUND BEEF, 226 g'], ['breast', 'PC® SLICED CHICKEN BREASTS, 400 G'], ['thighs', 'PC® CHICKEN THIGHS DRUMSTICKS, up to 870 g'], ['Pork roast', 'PC® WORLD OF FLAVOURS PORK ROAST, 730 g'], ['Steak', 'SEAQUEST YELLOWFIN TUNA STEAK, 92 g']]) assert.equal(meat(id, O('nofrills', n, 9)).length, 0, n);
});
test('meat: cheapest pound first, one ad per store, ties shared, expired ads out', () => {
  const r = meatDeals(data([O('zehrs', 'SALMON, 454 G', 12), O('nofrills', 'SALMON, 454 G', 10), O('nofrills', 'SALMON, 227 G', 9), O('walmart', 'SALMON, 454 G', 10), O('sobeys', 'SALMON, 454 G', 1, { to: '2026-12-27' })]), D);
  assert.deepEqual(r.groups[0].meats[0].ads.map(a => a.offer.store), ['nofrills', 'walmart', 'zehrs']);
  assert.deepEqual(Object.fromEntries(r.wins), { nofrills: 1, walmart: 1 }); assert.equal(r.none.length, 7);
});
test('a per-kg price in the small print means the ad is per pound', () => {
  assert.ok(kgSays({ name: 'Drumsticks, Family Size 9.9/kg', price: 4.49 }, {})); assert.ok(kgSays({ name: 'Pork Roasts 9:90/kg', price: 4.49 }, {}));
  assert.ok(!kgSays({ name: 'Ham 500 g', price: 4.49 }, { description: '15.00/kg' }));
});
test('a hand-typed item finds a per-pound ad', () => {
  const r = compare([{ id: 'c1', name: 'Pork tenderloin', unit: 'each', qty: 1, typical: 0, on: true }], {}, data([O('nofrills', "PORK TENDERLOIN,2's", 2.99, { per: 'lb' })]), D);
  assert.equal(r.stores.find(s => s.id === 'nofrills').own[0].offer.price, 2.99);
});
test('meat savings: the flyer comes first, a guess is marked, and doubtful ads claim nothing', () => {
  assert.deepEqual(saving({ price: 10.88, per: 'lb', off: 4.11, pct: 27, story: 'SAVE UP TO $4.11 LB' }), { save: 4.11, pct: 27, perLb: true, upTo: true });
  assert.deepEqual(saving({ price: 10, per: 'lb', story: 'SAVE UP TO $1.79 LB' }), { save: 1.79, pct: 15, perLb: true, upTo: true });
  assert.equal(saving({ price: 6, pct: 33, story: 'SAVE UP TO 33%' }).save, 0);
  assert.equal(saving({ price: 23, story: 'PC Optimum Get 5,000 pts, $5 back in points' }), null); // points aren't money off
  assert.equal(meat('breast', O('nofrills', 'CHICKEN BREAST', 3.63, { per: 'lb' }))[0].deal.about, true);
  assert.equal(meat('breast', O('nofrills', 'CHICKEN BREAST', 13, { per: 'lb' }))[0].deal, null); // dearer than usual
  assert.equal(meat('fish', O('zehrs', 'SEAQUEST TILAPIA, 1.36 KG', 9))[0].deal, null); // may be whole fish
  assert.equal(meat('Pork tenderloin', O('nofrills', 'PORK TENDERLOIN', 2.99, { per: 'lb' }))[0].deal, null); // no usual price known
});
test('meats are grouped by kind, biggest saving first, and every steak ad is listed', () => {
  const r = meatDeals(data([O('nofrills', 'CHICKEN BREAST', 6, { per: 'lb' }), O('nofrills', 'DRUMSTICKS', 1, { per: 'lb' }), O('zehrs', 'PORK BACK RIBS', 4, { per: 'lb' }), O('superstore', 'STRIPLOIN GRILLING STEAK', 11, { per: 'lb' }), O('superstore', 'FAST FRY STEAK', 9, { per: 'lb' }), O('zehrs', 'SALMON, 454 G', 9)]), D);
  assert.deepEqual(r.groups.map(g => [g.id, g.meats.map(m => m.meat.id)]), [['chicken', ['drumsticks', 'breast']], ['pork', ['Pork ribs']], ['beef', ['Steak']], ['fish', ['salmon']]]);
  assert.equal(r.groups[2].meats[0].ads.length, 2);
});
test('Steak on the list finds beef, not basa steaks', () => {
  const r = compare([{ id: 'c1', name: 'Steak', unit: 'each', qty: 1, typical: 0, on: true, ...cutRules('Steak') }], {}, data([O('superstore', 'ASC BASA STEAKS, 1 KG', 8), O('superstore', 'STRIPLOIN GRILLING STEAK', 10.88, { per: 'lb' })]), D);
  assert.equal(r.stores.find(s => s.id === 'superstore').own[0].offer.price, 10.88);
  assert.equal(cutRules('Pickles'), undefined);
});
test('points are called out for everything on the list, priced or not', () => {
  assert.equal(pointsIn('SAVE UP TO $2.48 when you buy 2, Get PC Optimum 1,000 pts when you buy 2, $1 back in points'), '1,000 pts');
  assert.equal(pointsIn("That's like $10 toward your groceries 1,000 Scene+ PTS when you buy 1"), '1,000 pts');
  assert.equal(pointsIn('PC Optimum Get 5,000 pts, $5 back in points'), '5,000 pts'); assert.equal(pointsIn('SAVE UP TO 33%'), null); assert.equal(pointsIn(undefined), null);
  const I = (id, name, on = true) => ({ id, name, unit: 'each', qty: 1, typical: 0, on }), story = '500 pts';
  const r = compare([I('c1', 'Pickles'), I('c2', 'Olives'), I('c3', 'Crackers', false)], {}, data([O('zehrs', 'PICKLES', 4, { story }), O('zehrs', 'OLIVES', null, { story }), O('zehrs', 'CRACKERS', 3, { story }), O('nofrills', 'PICKLES', 4, { story: 'SAVE 20%' }), O('sobeys', 'PICKLES', 4, { story: '100 Scene+ PTS when you buy 2' })]), D);
  const at = s => r.stores.find(x => x.id === s)?.points.map(p => p.item.name);
  assert.deepEqual(at('zehrs'), ['Pickles', 'Olives']); assert.deepEqual(at('nofrills'), []); assert.deepEqual(at('sobeys'), []); // unticked items and plain sales stay out
});
test('members-only prices count at the PC Optimum stores alone', () => {
  const p = (store, note) => activeOffers(data([O(store, 'SHRIMP, 340 G', 8.99, { member: true, off: 1, story: 'MEMBERS SAVE $1', note })]), D).map(o => [o.price, !!o.member]);
  assert.deepEqual(p('nofrills', ''), [[8.99, true]]);
  assert.deepEqual(p('sobeys', '9.99 without Scene+ Card'), [[9.99, false]]);
  assert.deepEqual(p('sobeys', ''), []);
});
