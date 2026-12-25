// Checks the AI's homework. For every ingredient and step, the AI must quote
// the words it read. This file checks, with plain code and no AI, that the
// quote really is in the source text. Anything that can't be found is left out.

const FRACTIONS: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8'
};

const NUMBER_WORDS: Record<string, string> = {
  half: '1/2', quarter: '1/4', a: '1', an: '1', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12'
};

/** Lower case, simple fractions, no punctuation, single spaces: so small differences in typing don't matter. */
export function normalise(s: string): string {
  return s
    .replace(/[½⅓⅔¼¾⅕⅛⅜⅝⅞]/g, (f) => ` ${FRACTIONS[f]} `)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/⁄/g, '/')
    .toLowerCase()
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/(\d)\.(?=\d)/g, '$1_')
    .replace(/[^a-z0-9/_]+/g, ' ')
    .replace(/_/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Is this quote really in the text? */
export function quoteFound(quote: string, text: string): boolean {
  const q = normalise(quote);
  return q.length >= 3 && ` ${normalise(text)} `.includes(` ${q} `);
}

// The same food under its Australian name (first) and overseas names. The app
// shows the Australian one, so "1 cup cilantro" is allowed to prove "coriander".
// Only true synonyms belong here: double cream is not thickened cream.
const SAME_FOOD: string[][] = [
  ['capsicum', 'bell pepper', 'red pepper', 'green pepper', 'yellow pepper'],
  ['coriander', 'cilantro'],
  ['spring onion', 'scallion', 'green onion'],
  ['prawn', 'shrimp'],
  ['zucchini', 'courgette'],
  ['eggplant', 'aubergine'],
  ['beef mince', 'ground beef'],
  ['pork mince', 'ground pork'],
  ['chicken mince', 'ground chicken'],
  ['turkey mince', 'ground turkey'],
  ['lamb mince', 'ground lamb'],
  ['cornflour', 'cornstarch', 'corn starch'],
  ['plain flour', 'all purpose flour'],
  ['icing sugar', 'powdered sugar', 'confectioners'],
  ['bicarb', 'baking soda'],
  ['chilli', 'chili', 'chile'],
  ['yoghurt', 'yogurt'],
  ['rocket', 'arugula'],
  ['stock', 'broth'],
  ['beetroot', 'beet'],
  ['calamansi', 'kalamansi']
];

// Words that don't say what the food is, so they can't prove it on their own.
const VAGUE = new Set(
  'fresh dried large small medium chopped diced sliced minced ground whole boneless skinless grated cooked raw of and or the for to taste optional finely thinly red green white black brown yellow extra virgin low fat salted unsalted cup cups tbsp tsp clove cloves piece pieces'.split(' ')
);

/** "limes" and "lime", "tomatoes" and "tomato", "berries" and "berry" each become the same word. */
const stem = (w: string) => w.replace(/ies$/, 'y').replace(/s$/, '').replace(/e$/, '');

/** Does the quote name this food? "beef mince" is proven by "500g beef mince", not by "2 tbsp soy sauce". */
export function namesFood(name: string, quote: string): boolean {
  const n = normalise(name);
  const q = normalise(quote);
  const words = n.split(' ').filter((w) => w.length > 2 && !/\d/.test(w));
  const solid = words.filter((w) => !VAGUE.has(w));
  const inQuote = new Set(q.split(' ').map(stem));
  // Names made only of vague words ("ground black pepper" has "pepper") fall back to all their words.
  if ((solid.length ? solid : words).some((w) => inQuote.has(stem(w)))) return true;
  return SAME_FOOD.some((group) => group.some((g) => n.includes(g)) && group.some((g) => q.includes(g)));
}

/**
 * Does the name use only words from the quote, or the Australian word for them?
 * What comes after a comma is how it's prepared ("onion, diced"), so that part is free.
 */
export function ownWords(name: string, quote: string): boolean {
  const q = normalise(quote);
  const same = SAME_FOOD.filter((group) => group.some((g) => q.includes(g))).map((group) => group[0]);
  const known = new Set([q, ...same].join(' ').split(' ').map(stem));
  return normalise(name.split(',')[0])
    .split(' ')
    .every((w) => w.length <= 2 || /^(?:and|for|the|with)$/.test(w) || known.has(stem(w)));
}

/** Does a line of this text say it feeds this many? */
export const servingsFound = (n: number, text: string) =>
  text.split('\n').some((l) => /\b(?:serv|mak|yield|feed|portion|people|person)/i.test(l) && amountFound(String(n), l));

const numbersIn = (s: string) => (normalise(s).match(/\d+(?:\.\d+)?(?:\/\d+)?/g) ?? []) as string[];

const asNumber = (s: string) => {
  const [a, b] = s.split('/').map(Number);
  return b ? a / b : a;
};

/** Is every number in the amount also in the quote? ("two" counts as 2.) */
export function amountFound(q: string, quote: string): boolean {
  const have = new Set(numbersIn(quote).map(asNumber));
  for (const w of normalise(quote).split(' ')) if (NUMBER_WORDS[w]) have.add(asNumber(NUMBER_WORDS[w]));
  return numbersIn(q).every((n) => have.has(asNumber(n)));
}

export interface Claimed {
  q: string;
  name: string;
  /** Which source it says it read this in: "S1", "S2"… */
  source: string;
  quote: string;
}

export interface Checked<T> {
  kept: T[];
  /** Names that couldn't be found in any source, so they were left out. */
  dropped: string[];
  /** Kept, but the amount wasn't in the source, so it was cleared. */
  amountCleared: string[];
}

/** Keeps only ingredients whose quote is really in the source they point to. */
export function checkIngredients<T extends Claimed>(items: T[], texts: Map<string, string>): Checked<T> {
  const out: Checked<T> = { kept: [], dropped: [], amountCleared: [] };
  for (const i of items) {
    const text = texts.get(i.source);
    if (!text || !quoteFound(i.quote, text) || !namesFood(i.name, i.quote)) {
      out.dropped.push(i.name);
    } else if (i.q && !amountFound(i.q, i.quote)) {
      out.kept.push({ ...i, q: '' });
      out.amountCleared.push(i.name);
    } else {
      out.kept.push(i);
    }
  }
  return out;
}
