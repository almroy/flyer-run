// Default grocery list. `typical` is a rough PLACEHOLDER price, not a looked-up one:
// it is the same for every store, so it never affects which store wins.
// kind/amount describe one unit you buy (ct = count, g, ml).
// priceFor: what one unit means when `unit` doesn't say.
// check: [what the ad should say, reminder shown when it doesn't].
// match: flyer names that count. swap: acceptable substitutes, used only when cheaper.
const s = (id, name, unit, kind, amount, typical, match, x = {}) => ({ id, name, unit, kind, amount, typical, match, qty: 1, ...x });
// Printed as PC or President's Choice. Not "4 PC" (pieces).
const PC = '(^|[a-z,] ?)pc\\b|president.{0,2}s choice';
// Retired ids, never reuse: yogurt
export const STAPLES = [
  s('eggs', 'Eggs', 'dozen', 'ct', 12, 4.5, '\\beggs\\b', { not: 'chocolate|kinder|nog|cadbury|liquid|roll|devil' }),
  s('milk', 'Whole milk 3%', '4 L', 'ml', 4000, 6.5, 'homogenized|homo milk|3\\.25'),
  s('oranges', 'Navel oranges', '3 lb bag', 'g', 1360, 6, '\\boranges\\b', { not: 'juice|drink|soda' }),
  s('darkchoc', 'Dark chocolate 70%', '100 g bar', 'g', 100, 3.5, 'lindt excellence|dark chocolate|pc.{0,3} chocolate bar, 100', { not: 'chip|cover|almond|cookie|biscuit|baking|milk' }),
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
  s('lunchables', 'Schneiders Lunch Mate', 'each', 'ct', 1, 5, 'lunch ?mate', { not: 'ham slices' }),
  // One exact product on purpose: never add a swap here.
  s('hashbrown', 'McCain Savoury Herb Potato Patties', '600 g bag', 'g', 600, 4.5, 'mccain', { exact: true, need: 'savou?ry herb|breakfast|d[ée]jeuner|potato patt|9.minute|no.flip', check: ['savou?ry herb', 'check it includes Savoury Herb'] }),
  s('superfries', 'McCain Superfries, Crinkle Cut', '650 g', 'g', 650, 4, 'mccain.*fries|superfries', { not: 'sweet potato', check: ['crinkle', 'check it includes Crinkle Cut'] }),
  s('breast', 'Chicken breast', '1 kg', 'g', 1000, 13, 'chicken breasts?\\b', { not: 'strips|breaded|stuffed|deli|nugget|sliced' }),
  s('beef', 'Ground beef, grass-fed', '900 g', 'g', 900, 16, 'ground beef', { need: 'grass' }),
  s('drumsticks', 'Chicken drumsticks', '1 kg', 'g', 1000, 9, '\\bdrumsticks?\\b', { not: 'breaded|turkey|ice cream|frozen dessert|cone' }),
  s('leanbeef', 'Lean ground beef', '900 g', 'g', 900, 14, '\\blean ground beef', { not: 'pork|plant|beyond|meatball|burger|patties' }),
  s('fish', 'White fish (cod, tilapia, basa…)', '800 g', 'g', 800, 16, '\\b(tilapia|basa|cod|sole|poll[aou]ck|haddock|haddon|halibut|trout|pickerel)\\b|fish fillets?', { not: 'breaded|battered|sticks|\\bbits\\b|burger|cakes|smoked|salted|surimi|flavoured|biscuit|\\boil\\b|liver|cat |dog|shoe', check: ['fil+ets?|filets?', 'check it’s fillets, not whole fish'] }),
  s('shrimp', 'Shrimp', '400 g', 'g', 400, 11, 'shrimp|prawns?\\b', { not: 'breaded|battered|chips|appetizer|sauce|\\btray|\\bring\\b|coconut|cracker|paste|noodle|dumpling|tempura|flavour|cat |wonton|roll' }),
  s('salmon', 'Salmon', '450 g', 'g', 450, 16, '\\bsalmon\\b', { not: 'smoked|gravlax|wellington|canned|clover leaf|gold seal|burger|cat |dog|sushi|jerky|roll|breaded' }),
  s('gronion', 'Green onions', 'bunch', 'ct', 1, 1.5, 'green onions'),
  s('butter', 'Butter', '454 g', 'g', 454, 6, '\\bbutter\\b', { not: 'peanut|tart|croissant|shortbread|nut |almond|chicken|cookie|cups|squash|body|popcorn|potato|margarine|not butter' }),
  s('eggwhite', 'Egg whites', '500 g', 'g', 500, 5, 'egg whites'),
  s('spag', 'Spaghetti', '900 g', 'g', 900, 3.5, '(spaghetti|\\bpasta)\\b(?! (sauce|salad|side|bowl|meal|squash))', { not: 'gluten|fresh|frozen|olivieri|boyardee|heinz|lasagn|meat ?ball', check: ['spaghetti', 'check it includes spaghetti'] }),
  s('gfspag', 'Spaghetti, gluten-free', '340 g', 'g', 340, 4, 'gluten.?free.*(pasta|spaghetti)|(pasta|spaghetti).*gluten.?free'),
  s('marble', 'Marble cheese', '400 g', 'g', 400, 7, 'cheese (block|bar)s?\\b|compliments cheese, \\d', { not: 'cream|goat|cake', check: ['\\bbars?\\b|block', 'check it’s a marble block'] }),
  s('tacoseason', 'Taco seasoning', 'packet', 'ct', 1, 1.5, 'taco season'),
  s('tacoshell', 'Taco shells', '12-pack', 'ct', 12, 3.5, 'taco shells'),
  s('tomato', 'Tomatoes, beefsteak', '1 lb', 'g', 454, 3, 'beefsteak tomato', { swap: '(cluster|field|hothouse) tomato|tomatoes on the vine' }),
  s('strings', 'Cheese strings', 'pack', 'g', 336, 7.5, 'chee(se)? ?strings|string cheese'),
  s('gfoats', 'Quick oats, gluten-free', '1 kg', 'g', 1000, 6, 'gluten.?free.*oats|oats.*gluten.?free'),
  s('saran', 'Plastic wrap', 'roll', 'ct', 1, 4, 'saran|plastic wrap|cling wrap'),
  s('foil', 'Aluminum foil', 'roll', 'ct', 1, 6, 'alumini?um foil|\\bfoil wrap|alcan'),
  s('graham', 'Honey Maid graham crackers', 'box', 'g', 400, 4.5, 'honey maid|graham (crackers|wafers)', { not: 'annie|goldfish' }),
  s('borax', 'Borax', '2 kg box', 'g', 2000, 8, '\\bborax\\b'),
  s('tide', 'Tide Powder Laundry Detergent', 'box', 'ct', 1, 20, 'tide.*powder'),
  s('jalapeno', 'Jalapeño peppers', '225 g', 'g', 225, 1.5, 'jalap|jalep', { not: 'cheese|jack|sauce|popper|chips|dip|pickled|sausage|bread|pretzel|salsa|hummus|burger|stuffed' }),
  s('libert', 'Liberté Greek Yogurt 0%, Plain', '750 g tub', 'g', 750, 7, 'libert.*yog', { need: '^(?![^]*\\b([1-9]|1[0-2])(\\.\\d+)? ?%)|\\b0 ?%|(fat|non).?(free|fat)', not: '^(?![^]*greek)[^]*m[ée]dit|greek yog\\w* \\d(-\\d)? ?pk', check: ['^(?=[^]*plain)(?=[^]*(\\b0 ?%|(fat|non).?(free|fat)))', 'check it’s Greek, plain and 0% fat'] }),
  s('yop15', 'Yoplait YOP drinkable yogurt, 15-pack', '15 x 200 ml', 'ml', 3000, 15, '\\byop\\b', { exact: true, need: '\\b1\\d ?(x|pk|pack|ct|.s\\b)', check: ['\\b15 ?(x|pk|pack|ct|.s\\b)', 'check it’s the 15-pack'] }),
  s('yop1', 'Yoplait YOP drinkable yogurt, single', '200 ml bottle', 'ml', 200, 1.75, '\\byop\\b', { exact: true, not: '\\b([2-9]|1\\d) ?(x|pk|pack|ct|.s\\b)|^(?![^]*200)[^]*\\b1 ?l\\b' }),
  s('gfsoy', 'Kikkoman Gluten Free Soy Sauce', 'bottle', 'ml', 296, 5, 'kikkoman.*soy|soy.*kikkoman', { check: ['gluten.?free', 'check it’s the gluten-free one'] }),
  s('ketchup', 'French’s Tomato Ketchup', '1 L', 'ml', 1000, 5, 'french.?s((?!heinz)[^])*ketchup'),
  s('mustard', 'Yellow mustard', '400 ml', 'ml', 400, 2.5, '\\bmustard\\b', { not: 'dijon|honey|powder|seed|pretzel|greens|\\bham\\b|dressing|grain|pickle|chips|\\boil\\b', check: ['yellow', 'check it’s yellow mustard'] }),
  s('salami', 'Genoa salami, sliced', '175 g', 'g', 175, 5, 'genoa', { check: ['slice', 'check it’s sliced'] }),
  s('fruitcup', 'Dole Fruit Bowls, Fruit Salad with Extra Cherries', '4-cup pack', 'ml', 428, 4.25, '\\bdole\\b.*(fruit (bowl|cup|salad)|cherr)', { exact: true, check: ['cherr', 'check it includes Extra Cherries'] }),
  s('bleach', 'Bleach', '2.4 L', 'ml', 2400, 5.5, '\\bbleach\\b|\\bjavex\\b', { not: 'with bleach|bleach.?free|non.?chlorine|colou?r.?safe|bathroom|hair|bleach (spray|pen|gel|wipes|foam|cleaner)' }),
  s('babycarrot', 'Baby (or mini) carrots', '340 g', 'g', 340, 2.5, '\\b(baby|mini)[- ]?(cut |peeled )?carrots?\\b'),
  s('whiteonion', 'White onion', 'each', 'g', 250, 1, '\\bwhite,?( or)?( \\w+)? onions?\\b', { not: 'cheddar|onion (ring|dip)|chips|pickled|green|bread|pearl|soup' }),
  s('livelettuce', 'PC Live Lettuce Trio', 'each', 'ct', 1, 4, 'live lettuce|living lettuce|lettuce trio', { exact: true, need: PC, check: ['trio', 'check it’s the Trio'] }),
  s('haven', 'Haven Greens lettuce', '113 g', 'g', 113, 4, '\\bhavens?\\b.*(green|lettuce|leaf|spring mix)', { not: '\\bkits?\\b' }),
  s('filters', 'No. 4 Cone Coffee Filters', '100 filters', 'ct', 100, 4.5, '(coffee|cone|paper|no\\.? ?4|# ?4)[^,]{0,15} filters?\\b', { not: 'reusable|coffee ?maker|water|basket|furnace', check: ['cone|(#|no\\.?|number) ?4\\b', 'check they’re No. 4 cone'] }),
  s('soy', 'Kikkoman Soy Sauce', 'bottle', 'ml', 296, 4.5, 'kikkoman.*soy|soy.*kikkoman', { not: 'gluten.?free soy' }),
  s('crisponion', 'President’s Choice Crispy Onions', 'pack', 'ct', 1, 3.5, '(crispy|fried) onions?\\b(?! ring)', { exact: true, need: PC, check: ['crispy', 'check it’s Crispy Onions'] }),
  // One exact product on purpose (the Pure line, not regular Kraft dressing): never add a swap here.
  s('krafgreek', 'Kraft Pure Dressing & Marinade Cucumber Greek', '355 ml bottle', 'ml', 355, 5.99, '\\bpure\\b.{0,12}kraft|kraft.*(dressing|marinade|\\bpure\\b)', { exact: true, need: '\\bpure\\b|\\b355\\b|cucumber.{0,3}greek', not: 'peanut', check: ['cucumber.{0,3}greek', 'check it includes Pure Cucumber Greek'] }),
  s('buns', 'Hamburger buns', '8-pack', 'ct', 8, 3.5, 'burger[^,]{0,20} buns|\\bbuns 8', { not: 'gluten' }),
  // One exact product on purpose: never add a swap here.
  s('gfbuns', 'PC Gluten Free Hamburger Buns', '320 g bag of 4', 'ct', 4, 7.25, 'gluten.?free.*buns|buns.*gluten.?free', { exact: true, need: PC, not: '^(?![^]*burger)[^]*(hot dog|cinnamon|hot cross)', check: ['burger', 'check it’s the hamburger buns'] }),
];

// Order of the sections on the Home tab.
export const GROUPS = {
  Produce: 'livelettuce haven babycarrot whiteonion redpep jalapeno cucumber tomato gronion bananas oranges strawb raspb blackb blueb',
  'Meat & fish': 'breast thighs drumsticks leanbeef beef fish shrimp salmon salami lunchables',
  'Dairy & eggs': 'eggs eggwhite milk protmilk libert yop15 yop1 butter marble strings',
  Frozen: 'kale avocado hashbrown superfries',
  Pantry: 'buns gfbuns spag gfspag gfoats tacoshell tacoseason graham darkchoc fruitcup gfsoy soy ketchup mustard krafgreek crisponion filters',
  Household: 'tide bleach borax saran foil',
};
