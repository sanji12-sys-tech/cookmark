import { normalise, stem } from './words';

// Two word lists used to check imports. Neither ever adds an ingredient:
//   TAGALOG lets "bawang" prove "garlic" when a creator speaks Tagalog.
//   FOODS spots foods a creator mentions that didn't make it into the list, so you can be told.

/**
 * English name(s) first, then the Tagalog words for exactly the same food.
 * Leave out words that could be two foods (bagoong, pechay): those keep the creator's own word.
 */
export const TAGALOG: { english: string[]; tagalog: string[] }[] = [
  { english: ['garlic'], tagalog: ['bawang'] },
  { english: ['onion'], tagalog: ['sibuyas'] },
  { english: ['ginger'], tagalog: ['luya'] },
  { english: ['tomato'], tagalog: ['kamatis'] },
  { english: ['soy sauce'], tagalog: ['toyo'] },
  { english: ['vinegar'], tagalog: ['suka'] },
  { english: ['fish sauce'], tagalog: ['patis'] },
  { english: ['salt'], tagalog: ['asin'] },
  { english: ['pepper', 'black pepper'], tagalog: ['paminta'] },
  { english: ['peppercorn', 'whole black peppercorn', 'whole peppercorn'], tagalog: ['pamintang buo'] },
  { english: ['sugar'], tagalog: ['asukal'] },
  { english: ['bay leaf', 'bay leave'], tagalog: ['laurel', 'dahon ng laurel'] },
  { english: ['chicken'], tagalog: ['manok'] },
  { english: ['pork'], tagalog: ['baboy'] },
  { english: ['pork belly'], tagalog: ['liempo'] },
  { english: ['beef'], tagalog: ['baka'] },
  { english: ['fish'], tagalog: ['isda'] },
  { english: ['prawn'], tagalog: ['hipon'] },
  { english: ['squid'], tagalog: ['pusit'] },
  { english: ['milkfish'], tagalog: ['bangus'] },
  { english: ['mackerel'], tagalog: ['makarel', 'macarel'] },
  { english: ['tofu'], tagalog: ['tokwa'] },
  { english: ['egg'], tagalog: ['itlog'] },
  { english: ['coconut milk'], tagalog: ['gata'] },
  { english: ['oil', 'cooking oil'], tagalog: ['mantika'] },
  { english: ['butter'], tagalog: ['mantikilya'] },
  { english: ['milk'], tagalog: ['gatas'] },
  { english: ['cheese'], tagalog: ['keso'] },
  { english: ['flour'], tagalog: ['harina'] },
  { english: ['cornflour'], tagalog: ['gawgaw'] },
  { english: ['rice'], tagalog: ['bigas', 'kanin'] },
  { english: ['cooked rice'], tagalog: ['kanin'] },
  { english: ['water'], tagalog: ['tubig'] },
  { english: ['cabbage'], tagalog: ['repolyo'] },
  { english: ['potato'], tagalog: ['patatas'] },
  { english: ['sweet potato'], tagalog: ['kamote'] },
  { english: ['pumpkin'], tagalog: ['kalabasa'] },
  { english: ['eggplant'], tagalog: ['talong'] },
  { english: ['taro'], tagalog: ['gabi'] },
  { english: ['radish'], tagalog: ['labanos'] },
  { english: ['snake bean'], tagalog: ['sitaw'] },
  { english: ['winged bean'], tagalog: ['sigarilyas'] },
  { english: ['bean sprout'], tagalog: ['toge', 'togue'] },
  { english: ['water spinach'], tagalog: ['kangkong'] },
  { english: ['bitter melon'], tagalog: ['ampalaya'] },
  { english: ['choko'], tagalog: ['sayote'] },
  { english: ['chilli'], tagalog: ['sili', 'siling'] },
  { english: ['tamarind'], tagalog: ['sampalok'] },
  { english: ['annatto'], tagalog: ['atsuete', 'achuete'] },
  { english: ['peanut'], tagalog: ['mani'] }
];

/** Whole words only, singular or plural: "asin" is not in "basin". */
export const hasWords = (text: string, words: string) => {
  const line = (s: string) => ` ${normalise(s).split(' ').map(stem).join(' ')} `;
  return line(text).includes(line(words));
};

// The name to show first, then other ways of saying it. Longer names are looked
// for first, so "oyster sauce" isn't also counted as "oyster". Words that often mean something
// else ("orange", "stock", "date") and things nobody forgets (salt, pepper, water) are left out.
const FOODS: string[][] = [
  ['oyster sauce'], ['soy sauce', 'toyo'], ['fish sauce', 'patis'], ['hoisin sauce', 'hoisin'], ['worcestershire sauce', 'worcestershire'], ['tomato sauce', 'ketchup'], ['sweet chilli sauce', 'sweet chili sauce'],
  ['chilli sauce', 'chili sauce', 'sriracha', 'hot sauce'], ['gochujang'], ['gochugaru'], ['miso'], ['mirin'], ['sake', 'japanese rice wine'], ['shaoxing wine', 'rice wine', 'cooking wine'], ['rice vinegar', 'rice wine vinegar'], ['vinegar', 'suka'],
  ['sesame oil'], ['sesame seeds'], ['olive oil'], ['mayonnaise', 'mayo'], ['mustard'], ['honey'], ['maple syrup'], ['peanut butter'], ['tahini'],
  ['tomato paste'], ['passata', 'tomato puree'], ['coconut milk', 'gata'], ['coconut cream'], ['stock', 'chicken broth', 'beef broth', 'bone broth', 'vegetable broth', 'chicken stock', 'beef stock', 'vegetable stock', 'broth'],
  ['garlic powder'], ['onion powder'], ['chilli powder', 'chili powder'], ['chilli flakes', 'chili flakes', 'red pepper flakes', 'crushed red pepper'], ['five spice'], ['paprika'], ['cumin'], ['turmeric'], ['cinnamon'], ['oregano'], ['thyme'], ['rosemary'], ['cayenne'], ['curry powder'], ['garam masala'],
  ['bay leaves', 'bay leaf', 'laurel'], ['star anise'], ['msg', 'ajinomoto'], ['sinigang mix', 'magic sinigang'],
  ['brown sugar'], ['sugar', 'asukal'], ['baking powder'], ['baking soda', 'bicarb'], ['cornflour', 'cornstarch', 'corn starch', 'corn flour', 'gawgaw'], ['potato starch', 'sweet potato starch'], ['breadcrumbs', 'panko'], ['flour', 'harina'],
  ['sour cream'], ['cream cheese'], ['thickened cream', 'heavy cream', 'double cream', 'cooking cream'], ['buttermilk'], ['condensed milk'], ['evaporated milk'], ['butter', 'mantikilya'], ['parmesan'], ['mozzarella'], ['cheddar'], ['feta'], ['yoghurt', 'yogurt'], ['milk', 'gatas'], ['egg', 'itlog'],
  ['spring onion', 'green onion', 'scallion'], ['onion', 'sibuyas'], ['shallot'], ['garlic', 'bawang'], ['ginger', 'luya'], ['tomato', 'kamatis'], ['capsicum', 'bell pepper'], ['carrot'], ['potato', 'patatas'], ['sweet potato', 'kamote'], ['broccoli'], ['cabbage', 'repolyo'], ['spinach'], ['kangkong', 'water spinach'],
  ['mushroom', 'kabute'], ['zucchini', 'courgette'], ['eggplant', 'aubergine', 'talong'], ['cucumber'], ['celery'], ['okra'], ['green beans'], ['bean sprouts'], ['edamame'], ['avocado'], ['lemongrass'], ['calamansi', 'kalamansi'], ['lemon'], ['lime'], ['coriander', 'cilantro'], ['parsley'], ['basil'], ['tamarind', 'sampalok'],
  ['bacon'], ['tofu', 'tokwa'], ['prawn', 'shrimp', 'hipon'], ['noodles'], ['pasta', 'spaghetti']
];
const BY_LENGTH = FOODS.flatMap((all) => all.map((word) => ({ word: ` ${normalise(word).split(' ').map(stem).join(' ')} `, all }))).sort((a, b) => b.word.length - a.word.length);

// "or honey", "instead of butter", "without egg": a choice, not something left out.
const NOT_USED = /\b(?:(?:or|without|no|not|like)(?: \S+){0,3}|(?:instead|substitut\w*|sub|swap)(?: \S+){0,7}) $/;

// "fresh veggies": the creator names a kind of food, but not which ones.
const GENERAL = /\b(?:(?:fresh|mixed|assorted|other|more|favou?rite) )?(?:veggies|veggie|vegetables|veg|gulay|toppings|spices|herbs|seasonings|aromatics)\b/gi;

/** Is this only a kind of food ("fresh vegetables"), not a food you could buy? */
export const isGeneral = (name: string) => normalise(name).replace(GENERAL, '').trim() === '';

/** The words a creator uses for foods they don't name, e.g. "fresh veggies". */
export const generalWords = (text: string) => [...new Set((text.replace(/#\S+/g, ' ').match(GENERAL) ?? []).map((w) => w.toLowerCase()))];

/** Foods in this text that none of the ingredients already covers. */
export function foodsMentioned(text: string, have: string[]): string[] {
  const covered = have.map((h) => ` ${normalise(h).split(' ').map(stem).join(' ')} `);
  const found = new Map<string, number>();
  for (const raw of text.split('\n')) {
    if (/https?:|www\./i.test(raw)) continue;
    let line = ` ${normalise(raw.replace(/#\S+/g, ' ')).split(' ').map(stem).join(' ')} `;
    for (const { word, all } of BY_LENGTH) {
      for (let at = line.indexOf(word); at >= 0; at = line.indexOf(word)) {
        const known = all.some((w) => covered.some((c) => c.includes(` ${normalise(w).split(' ').map(stem).join(' ')} `)));
        if (!known && !NOT_USED.test(line.slice(0, at + 1))) found.set(all[0], Math.min(at, found.get(all[0]) ?? Infinity));
        // Used up, so "soy sauce" isn't found again inside something longer.
        line = `${line.slice(0, at)} ${'·'.repeat(word.length - 2)} ${line.slice(at + word.length)}`;
      }
    }
  }
  return [...found].sort((a, b) => a[1] - b[1]).map(([name]) => name);
}
