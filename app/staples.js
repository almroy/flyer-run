// Default grocery list. `typical` is a rough PLACEHOLDER price, not a looked-up one:
// it is the same for every store, so it never affects which store wins.
// kind/amount describe one unit you buy (ct = count, g, ml).
// priceFor: what one unit means on the Prices tab, when `unit` doesn't say.
// check: [what the ad should say, reminder shown when it doesn't].
// match: flyer names that count. swap: acceptable substitutes, used only when cheaper.
const s = (id, name, unit, kind, amount, typical, match, x = {}) => ({ id, name, unit, kind, amount, typical, match, qty: 1, ...x });
export const STAPLES = [
  s('eggs', 'Eggs', 'dozen', 'ct', 12, 4.5, '\\beggs\\b', { not: 'chocolate|kinder|nog|cadbury|liquid|roll' }),
  s('milk', 'Whole milk 3%', '4 L', 'ml', 4000, 6.5, 'homogenized|homo milk|3\\.25'),
  s('oranges', 'Navel oranges', '3 lb bag', 'g', 1360, 6, '\\boranges\\b', { not: 'juice|drink|soda' }),
  s('darkchoc', 'Dark chocolate 70%', '100 g bar', 'g', 100, 3.5, 'lindt excellence|dark chocolate|pc.{0,3} chocolate bar, 100', { not: 'chip|cover|almond|cookie|biscuit|baking|milk' }),
  s('yogurt', 'Greek yogurt 0%', '750 g tub', 'g', 750, 6, 'greek yog', { swap: 'libert. yogurt tubs', need: '^(?![^]*\\b([1-9]|1[0-2])(\\.\\d+)? ?%)|\\b0 ?%|(fat|non).?(free|fat)', check: ['\\b0 ?%|(fat|non).?(free|fat)', 'check it’s 0% fat'] }),
  s('redpep', 'Red peppers', 'each', 'ct', 1, 2, 'red (bell |sweet )?peppers?\\b', { qty: 2, not: 'sauce|hot|roasted|crushed' }),
  s('cucumber', 'Cucumbers', 'each', 'ct', 1, 2, '(english|seedless) cucumbers', { qty: 2, not: 'mini' }),
  s('bananas', 'Bananas', 'bunch, 1 kg', 'g', 1000, 1.6, '\\bbananas\\b', { not: 'plantain|chips|bread' }),
  s('strawb', 'Strawberries', '1 lb', 'g', 454, 5, '\\bstrawberries\\b', { not: 'frozen|jam|yog' }),
  s('raspb', 'Raspberries', '6 oz', 'g', 170, 4.5, '\\braspberries\\b', { not: 'frozen|jam|yog' }),
  s('blackb', 'Blackberries', '6 oz', 'g', 170, 4, '\\bblackberries\\b', { not: 'frozen|jam|yog' }),
  s('blueb', 'Blueberries', 'pint', 'g', 170, 4.5, '\\bblueberries\\b', { not: 'frozen|jam|yog' }),
  s('kale', 'Frozen kale', '500 g', 'g', 500, 4, 'frozen.*kale|kale.*frozen'),
  s('avocado', 'Frozen avocado', '500 g', 'g', 500, 6, 'frozen.*avocado|avocado.*(chunks|frozen)'),
  s('protmilk', 'Protein milk', 'any brand or size', 'ml', 1890, 6.5, 'protein[^,]{0,20} milk|\\bmilk[^,]{0,20}protein|fairlife|joyya|natrel[^,]{0,15} plus|ultra.?p[uūü]r\\b|ultra.?filtered[^,]{0,30} milk|\\bmilk[^,]{0,20}ultra.?filtered', { priceFor: 'carton, about 1.9 L', not: 'shake|\\bbars?\\b|powder|formula|muffin|pancake|cereal|yog|core power' }),
  s('thighs', 'Chicken thighs, boneless skinless', '1 kg', 'g', 1000, 16, '\\bthighs?\\b', { need: 'boneless', not: 'bone.in|skin.on|turkey|breaded|strips|nugget', check: ['skinless', 'check it’s skinless'] }),
  s('lunchables', 'Lunchables', 'each', 'ct', 1, 5, 'lunchables|lunch mate', { not: 'ham slices' }),
  // One exact product on purpose: never add a swap here.
  s('hashbrown', 'McCain Savoury Herb Potato Patties', '600 g bag', 'g', 600, 4.5, 'mccain', { exact: true, need: 'savou?ry herb|breakfast|d[ée]jeuner|potato patt|9.minute|no.flip', check: ['savou?ry herb', 'check it includes Savoury Herb'] }),
  s('breast', 'Chicken breast', '1 kg', 'g', 1000, 17, 'chicken breasts?\\b', { not: 'strips|breaded|stuffed|deli|nugget' }),
  s('beef', 'Ground beef, grass-fed', '900 g', 'g', 900, 16, 'ground beef', { need: 'grass' }),
  s('gronion', 'Green onions', 'bunch', 'ct', 1, 1.5, 'green onions'),
  s('butter', 'Butter', '454 g', 'g', 454, 6, '\\bbutter\\b', { not: 'peanut|tart|croissant|shortbread|nut |almond|chicken|cookie|cups|squash|body|popcorn' }),
  s('eggwhite', 'Egg whites', '500 g', 'g', 500, 5, 'egg whites'),
  s('spag', 'Spaghetti', '900 g', 'g', 900, 3.5, '(spaghetti|\\bpasta)\\b(?! (sauce|salad|side|bowl|meal|squash))', { not: 'gluten|fresh|frozen|olivieri|boyardee|heinz|lasagn|meat ?ball', check: ['spaghetti', 'check it includes spaghetti'] }),
  s('gfspag', 'Spaghetti, gluten-free', '340 g', 'g', 340, 4, 'gluten.?free.*(pasta|spaghetti)|(pasta|spaghetti).*gluten.?free'),
  s('marble', 'Marble cheese', '400 g', 'g', 400, 7, 'cheese (block|bar)s?\\b', { not: 'cream|goat|cake' }),
  s('tacoseason', 'Taco seasoning', 'packet', 'ct', 1, 1.5, 'taco season'),
  s('tacoshell', 'Taco shells', '12-pack', 'ct', 12, 3.5, 'taco shells'),
  s('tomato', 'Tomatoes, beefsteak', '1 lb', 'g', 454, 3, 'beefsteak tomato', { swap: '(cluster|field|hothouse) tomato|tomatoes on the vine' }),
  s('strings', 'Cheese strings', 'pack', 'g', 336, 7.5, 'chee(se)? ?strings|string cheese'),
  s('gfoats', 'Quick oats, gluten-free', '1 kg', 'g', 1000, 6, 'gluten.?free.*oats|oats.*gluten.?free'),
  s('saran', 'Plastic wrap', 'roll', 'ct', 1, 4, 'saran|plastic wrap|cling wrap'),
  s('foil', 'Aluminum foil', 'roll', 'ct', 1, 6, 'alumini?um foil|\\bfoil wrap|alcan'),
  s('graham', 'Honey Maid graham crackers', 'box', 'g', 400, 4.5, 'honey maid|graham (crackers|wafers)', { not: 'annie|goldfish' }),
  s('borax', 'Borax', '2 kg box', 'g', 2000, 8, '\\bborax\\b'),
  s('tide', 'Tide powder, cold water', 'box', 'ct', 1, 20, 'tide.*powder'),
  s('buns', 'Hamburger buns', '8-pack', 'ct', 8, 3.5, 'burger[^,]{0,20} buns|\\bbuns 8', { not: 'gluten' }),
  // One exact product on purpose: never add a swap here.
  s('gfbuns', 'PC Gluten Free Hamburger Buns', '320 g bag of 4', 'ct', 4, 7.25, 'gluten.?free.*buns|buns.*gluten.?free', { exact: true, need: '(^|[a-z,] ?)pc\\b|president.{0,2}s choice', not: '^(?![^]*burger)[^]*(hot dog|cinnamon|hot cross)', check: ['burger', 'check it’s the hamburger buns'] }),
];

// Order of the sections on the List tab.
export const GROUPS = {
  Produce: 'redpep cucumber tomato gronion bananas oranges strawb raspb blackb blueb',
  Meat: 'breast thighs beef lunchables',
  'Dairy & eggs': 'eggs eggwhite milk protmilk yogurt butter marble strings',
  Frozen: 'kale avocado hashbrown',
  Pantry: 'buns gfbuns spag gfspag gfoats tacoshell tacoseason graham darkchoc',
  Household: 'tide borax saran foil',
};
