import { NUM, UNIT } from './recipe';

// Reads, scales and adds up amounts like "1 1/2 cups", "2-3 cloves" or "500 g".
// Spoons and cups are never turned into grams or millilitres: that depends on
// the ingredient, and an Australian tablespoon isn't an American one.

interface Amount {
  low: number;
  /** Same as low unless it's a range. */
  high: number;
  unit: string;
}

const GLYPHS: Record<string, number> = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8 };
const AMOUNT = new RegExp(`^(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?\\s*(.*)$`, 'i');
const KNOWN_UNIT = new RegExp(`^(?:${UNIT})\\.?$`, 'i');
const SAME: [RegExp, string][] = [
  [/^grams?$/, 'g'], [/^(?:litres?|liters?|l)$/, 'L'], [/^(?:tablespoons?|tbsps?)$/, 'tbsp'], [/^(?:teaspoons?|tsps?)$/, 'tsp'], [/^lbs$/, 'lb']
];
const NO_PLURAL = new Set(['', 'g', 'kg', 'ml', 'L', 'oz', 'lb', 'tbsp', 'tsp']);

function toNumber(s: string): number {
  return s
    .replace(/[½¼¾⅓⅔⅛]/g, (c) => ` ${GLYPHS[c]}`)
    .trim()
    .split(/\s+/)
    .reduce((sum, part) => {
      const [a, b] = part.split('/').map(Number);
      return sum + (b ? a / b : a);
    }, 0);
}

function unitName(raw: string): string {
  const u = raw.trim();
  if (!KNOWN_UNIT.test(u)) return u;
  const low = u.toLowerCase().replace(/\.$/, '');
  for (const [re, name] of SAME) if (re.test(low)) return name;
  return NO_PLURAL.has(low) ? low : low.replace(/(ch)es$/, '$1').replace(/s$/, '');
}

export function parseAmount(q: string): Amount | null {
  const m = q.trim().match(AMOUNT);
  if (!m) return null;
  const low = toNumber(m[1]);
  const high = m[2] ? toNumber(m[2]) : low;
  return low > 0 && high >= low ? { low, high, unit: unitName(m[3]) } : null;
}

function showNumber(n: number, unit: string): string {
  if (unit === 'g' || unit === 'ml') return String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
  if (unit === 'kg' || unit === 'L' || unit === 'lb') return String(Math.round(n * 100) / 100);
  const whole = Math.floor(n + 0.04);
  const rest = n - whole;
  if (Math.abs(rest) < 0.04) return String(whole);
  for (const [glyph, value] of Object.entries(GLYPHS)) if (Math.abs(rest - value) < 0.04) return `${whole || ''}${glyph}`;
  // 1.2 tsp isn't something you can measure; 1¼ is close enough.
  if (n >= 1) return showNumber(Math.round(n * 4) / 4, unit);
  const near = Object.entries(GLYPHS).sort((a, b) => Math.abs(n - a[1]) - Math.abs(n - b[1]))[0];
  return near[0];
}

function show({ low, high, unit }: Amount): string {
  // 1500 g reads better as 1.5 kg.
  if ((unit === 'g' || unit === 'ml') && low >= 1000) return show({ low: low / 1000, high: high / 1000, unit: unit === 'g' ? 'kg' : 'L' });
  const plural = high > 1 && KNOWN_UNIT.test(unit) && !NO_PLURAL.has(unit) ? (unit.endsWith('ch') ? `${unit}es` : `${unit}s`) : unit;
  const n = high > low ? `${showNumber(low, unit)}–${showNumber(high, unit)}` : showNumber(low, unit);
  return plural ? `${n} ${plural}` : n;
}

/** The amount for more or fewer servings. Anything that isn't a number stays as written. */
export function scaleAmount(q: string, factor: number): string {
  const a = Math.abs(factor - 1) < 0.001 ? null : parseAmount(q);
  return a ? show({ ...a, low: a.low * factor, high: a.high * factor }) : q;
}

/**
 * Adds amounts up where their units allow it: "500 g", "1 kg" and "2 tbsp"
 * make "1.5 kg + 2 tbsp". Empty when there was nothing to add together.
 */
export function addAmounts(qs: string[]): string {
  const totals = new Map<string, Amount>();
  let count = 0;
  for (const q of qs) {
    const a = parseAmount(q);
    if (!a) {
      if (q) return ''; // "a splash" can't be part of a total
      continue;
    }
    count++;
    const big = a.unit === 'kg' || a.unit === 'L';
    const unit = a.unit === 'kg' ? 'g' : a.unit === 'L' ? 'ml' : a.unit;
    const t = totals.get(unit) ?? { low: 0, high: 0, unit };
    totals.set(unit, { unit, low: t.low + a.low * (big ? 1000 : 1), high: t.high + a.high * (big ? 1000 : 1) });
  }
  if (totals.size >= count) return '';
  return [...totals.values()].map(show).join(' + ') + (qs.some((q) => !q) ? ' + some' : '');
}
