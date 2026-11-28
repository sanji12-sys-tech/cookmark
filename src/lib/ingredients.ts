// Cleans up ingredient names for the shopping list, so the same thing written
// different ways becomes one line: "salt, to taste", "Salt (for rice)" and
// "salt and pepper" all add to Salt. Whatever is taken out of a name (notes
// like "to taste" or "for sauce") is kept and shown next to the amount.
// Saved recipes are never changed; this only affects how the list is built.

export interface CleanIngredient {
  /** Clean display name, e.g. "Black pepper". */
  name: string;
  /** What was taken out of the name, e.g. "to taste, sauce". Empty if nothing. */
  note: string;
}

// Amounts or units written into the name itself, e.g. "½ tbsp worcestershire
// sauce", "+ 1 1/2 tsp cornflour", "litre beef stock".
const LEADING_AMOUNT = /^[+\s]*(?:[\d½¼¾⅓⅔⅛/.\-–]+\s*)+(?:(?:kg|g|ml|l|cups?|tbsp|tsp|litres?|liters?|cloves?)\b\.?)?\s*/i;
const LEADING_UNIT = /^(?:kg|g|ml|cups?|tbsp|tsp|litres?|liters?)\s+/i;

// Words that describe size or freshness but not a different product.
const FILLER = /\b(?:fresh|small|medium|large|cracked)\b/gi;

// Same item, different spellings. Applied to the lower-case name.
const SAME_AS: [RegExp, string][] = [
  [/\byogurt\b/g, 'yoghurt'],
  [/^plain greek yoghurt$/, 'greek yoghurt'],
  [/^(?:garlic cloves?|cloves? (?:of )?garlic)$/, 'garlic'],
  [/^(?:ground )?black pepper$|^pepper$/, 'black pepper'],
  [/^ground white pepper$/, 'white pepper']
];

// "salt and pepper", "salt & ground white pepper": two separate items.
const SALT_AND_PEPPER = /^salt\s*(?:and|&|\+)\s*(.*pepper)$/;

function tidy(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function sameAs(lower: string): string {
  let s = lower;
  for (const [re, to] of SAME_AS) s = s.replace(re, to);
  return s;
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Splits one ingredient name into one or more clean shopping-list items. */
export function splitIngredient(raw: string): CleanIngredient[] {
  const notes: string[] = [];
  let s = raw.trim();

  // (for sauce), (optional garnish), (28 g)
  s = s.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    if (inner.trim()) notes.push(inner.trim());
    return ' ';
  });
  s = tidy(s);

  // Amounts at the start of the name.
  const amount = s.match(LEADING_AMOUNT)?.[0] ?? '';
  if (amount.trim() && amount.length < s.length) {
    notes.unshift(tidy(amount.replace(/^\+\s*/, '')));
    s = s.slice(amount.length);
  }
  const unit = s.match(LEADING_UNIT)?.[0] ?? '';
  if (unit && unit.length < s.length) {
    notes.unshift(unit.trim());
    s = s.slice(unit.length);
  }

  // Everything after the first comma is preparation: ", diced", ", to taste".
  const comma = s.indexOf(',');
  if (comma > 0) {
    const after = tidy(s.slice(comma + 1));
    if (after) notes.unshift(after);
    s = s.slice(0, comma);
  }

  s = tidy(s.replace(FILLER, ' ')).toLowerCase();
  if (!s) s = tidy(raw).toLowerCase();

  const note = notes.join(', ');
  const sp = s.match(SALT_AND_PEPPER);
  const parts = sp ? ['salt', sp[1]] : [s];
  return parts.map((p) => ({ name: capitalise(sameAs(tidy(p))), note }));
}

/** Things a recipe lists but you don't buy, like "boiling water". */
export function notBought(name: string): boolean {
  return /^(?:cold |warm |hot |boiling |tap |ice[- ]cold )?water$/i.test(name.trim());
}

/** The key items are merged on: lower case, last word made singular ("limes" → "lime"). */
export function ingredientKey(name: string): string {
  const words = name.toLowerCase().split(' ');
  const last = words.pop() ?? '';
  let one = last;
  if (/oes$/.test(last)) one = last.slice(0, -2);
  else if (/ies$/.test(last) && last.length > 4) one = `${last.slice(0, -3)}y`;
  else if (/[^su]s$/.test(last) && last.length > 3) one = last.slice(0, -1);
  return [...words, one].join(' ');
}
