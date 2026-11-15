import { ALL_TAGS, TAG_LABELS, type Recipe, type Source, type Nutrition } from '../types';

export function fmtTime(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h} hr${m ? ` ${m} min` : ''}`;
}

export const isHighProtein = (r: Recipe) => !!r.nutrition && r.nutrition.protein >= 30;

export function tagLine(r: Recipe): string {
  const parts: string[] = [];
  if (isHighProtein(r)) parts.push('High protein');
  for (const t of ALL_TAGS) if (r.tags.includes(t)) parts.push(TAG_LABELS[t]);
  return parts.length ? parts.join(' · ') : 'Everyday';
}

export function metaLine(r: Recipe): string {
  const parts = [fmtTime(r.minutes)];
  if (r.nutrition) {
    parts.push(`${r.nutrition.kcal} kcal`, `${r.nutrition.protein} g protein`);
  } else {
    parts.push(`${r.ingredients.length} ingredients`);
  }
  return parts.join(' · ');
}

export function sourceOf(link: string): Source {
  if (/instagram\.com|instagr\.am/i.test(link)) return 'Instagram';
  if (/facebook\.com|fb\.watch|fb\.com/i.test(link)) return 'Facebook';
  if (/youtube\.com|youtu\.be/i.test(link)) return 'YouTube';
  return 'Web';
}

/** Splits "500 g chicken thighs" into amount and name. */
export function parseIngredientLine(line: string): { q: string; name: string } {
  const m = line.match(/^([\d/.½¼¾⅓⅔-]+\s*(?:kg|g|ml|l|cups?|tbsp|tsp|cloves?|heads?|stalks?|cans?|bunch(?:es)?|handfuls?|pinch(?:es)?|thumbs?)?\.?)\s+(.*)$/i);
  return m ? { q: m[1].trim(), name: m[2].trim() } : { q: '', name: line.trim() };
}

export interface NutritionTile {
  label: string;
  value: number;
  unit: string;
  high: boolean;
}

/** Thresholds for the soft-red "high" flag, per serving. */
export function nutritionTiles(n: Nutrition): NutritionTile[] {
  return [
    { label: 'Calories', value: n.kcal, unit: 'kcal', high: false },
    { label: 'Protein', value: n.protein, unit: 'g', high: false },
    { label: 'Carbs', value: n.carbs, unit: 'g', high: false },
    { label: 'Fat', value: n.fat, unit: 'g', high: false },
    { label: 'Saturated fat', value: n.sat, unit: 'g', high: n.sat >= 15 },
    { label: 'Fibre', value: n.fibre, unit: 'g', high: false },
    { label: 'Sugar', value: n.sugar, unit: 'g', high: n.sugar >= 15 },
    { label: 'Sodium', value: n.sodium, unit: 'mg', high: n.sodium >= 1500 }
  ];
}

/** Warm placeholder colours used when a recipe has no photo. */
export const TINTS = ['#E3DACC', '#EBCECE', '#CBCADB', '#BCD1CA'];

export function tintFor(id: string, offset = 0): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TINTS[(h + offset) % TINTS.length];
}

export const newId = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
