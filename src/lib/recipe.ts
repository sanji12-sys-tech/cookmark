import { ALL_TAGS, TAG_LABELS, type Ingredient, type Recipe, type Source, type Step, type Nutrition } from '../types';

export function fmtTime(min: number): string {
  if (!min) return 'Time not given';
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
  const parts = r.minutes ? [fmtTime(r.minutes)] : [];
  if (r.nutrition) {
    parts.push(`${r.nutrition.kcal} kcal`, `${r.nutrition.protein} g protein`);
  } else {
    parts.push(`${r.ingredients.length} ingredients`);
  }
  return parts.join(' · ');
}

/** The video id in a YouTube link of any shape, or ''. */
export function youtubeId(link: string): string {
  if (!URL.canParse(link)) return '';
  const u = new URL(link);
  const host = u.hostname.replace(/^(?:www|m|music)\./, '');
  const id = host === 'youtu.be' ? u.pathname.slice(1) : /^youtube(?:-nocookie)?\.com$/.test(host) ? (u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]+)/)?.[1] ?? '') : '';
  return /^[\w-]{11}$/.test(id) ? id : '';
}

export function sourceOf(link: string): Source {
  if (/instagram\.com|instagr\.am/i.test(link)) return 'Instagram';
  if (/facebook\.com|fb\.watch|fb\.com/i.test(link)) return 'Facebook';
  if (/tiktok\.com/i.test(link)) return 'TikTok';
  if (/youtube\.com|youtu\.be/i.test(link)) return 'YouTube';
  return 'Web';
}

// "500 g", "1 1/2 cups", "½ tsp", "2-3 cloves", "5": an amount at the start of a line.
export const NUM = String.raw`(?:\d+\s+\d+/\d+|\d+/\d+|\d+\s?[½¼¾⅓⅔⅛]|\d+(?:\.\d+)?|[½¼¾⅓⅔⅛])`;
export const UNIT =
  'kg|g|grams?|ml|l|litres?|liters?|oz|lbs?|cups?|tbsps?|tablespoons?|tsps?|teaspoons?|cloves?|heads?|stalks?|cans?|tins?|bunch(?:es)?|handfuls?|pinch(?:es)?|thumbs?|slices?|sticks?|sprigs?|packets?';
const AMOUNT_FIRST = new RegExp(`^(${NUM}(?:\\s*(?:-|–|to)\\s*${NUM})?(?:\\s*(?:${UNIT})\\b\\.?)?)\\s+(.*)$`, 'i');

/** Splits "500 g chicken thighs" into amount and name. */
export function parseIngredientLine(line: string): { q: string; name: string } {
  const m = line.match(AMOUNT_FIRST);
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

// --- The edit form's text boxes ---------------------------------------------
// Ingredients are one per line, with a line ending in ":" naming the part of
// the dish the lines under it are for. Steps are one per line, with "[2:15]"
// in front when the video shows that step at 2:15.

export function ingredientsToText(list: Ingredient[]): string {
  let group = '';
  return list
    .flatMap((i, n) => {
      const line = i.q ? `${i.q} ${i.name}` : i.name;
      const g = i.group ?? '';
      if (g === group) return [line];
      group = g;
      return [...(n ? [''] : []), `${g || 'Everything else'}:`, line];
    })
    .join('\n');
}

export function textToIngredients(text: string): Ingredient[] {
  let group = '';
  const out: Ingredient[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.endsWith(':')) {
      group = line.slice(0, -1).trim();
      if (group === 'Everything else') group = '';
    } else out.push({ ...parseIngredientLine(line), ...(group ? { group } : {}) });
  }
  return out;
}

/** Adds a line to the ingredients box, before the first "Sauce:" part so it isn't taken as part of the sauce. */
export function addIngredientLine(text: string, line: string): string {
  const lines = text.trimEnd() ? text.trimEnd().split('\n') : [];
  const part = lines.findIndex((l) => l.trim().endsWith(':'));
  if (part < 0) return [...lines, line].join('\n');
  const before = lines.slice(0, part).join('\n').trimEnd();
  return [...(before ? [before] : []), line, '', ...lines.slice(part)].join('\n');
}

/** 135 seconds is "2:15". */
export function fmtClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

export const stepsToText = (steps: Step[] = []) => steps.map((s) => (s.at === undefined ? s.text : `[${fmtClock(s.at)}] ${s.text}`)).join('\n');

export function textToSteps(text: string): Step[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^\[((?:\d+:)?\d+:\d\d)\]\s*(.+)$/);
      return m ? { text: m[2], at: m[1].split(':').reduce((a, x) => a * 60 + Number(x), 0) } : { text: l.replace(/^\d+\s*[.)]\s+/, '') };
    });
}

/** Ingredients in runs that share a group, for showing with headings. */
export function byGroup(list: Ingredient[]): { group: string; items: Ingredient[] }[] {
  const out: { group: string; items: Ingredient[] }[] = [];
  for (const i of list) {
    const g = i.group ?? '';
    if (out.at(-1)?.group === g) out.at(-1)!.items.push(i);
    else out.push({ group: g, items: [i] });
  }
  return out;
}

/** An older import whose ingredients were never compared with what the creator wrote. */
export const neverChecked = (r: Recipe) => !r.sample && !r.sources && !!youtubeId(r.link);
