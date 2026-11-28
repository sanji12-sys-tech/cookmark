import type { Recipe } from '../types';
import { metaLine, tintFor } from './recipe';
import { AISLES, aisleOf, type Aisle } from './aisles';
import { ingredientKey, notBought, splitIngredient } from './ingredients';

export interface ShoppingUse {
  q: string;
  /** What was taken out of the name when cleaning it, e.g. "to taste" or "for sauce". */
  note: string;
  recipe: string;
  colour: string;
}

/** "1 tbsp (finely chopped)", or "Some (to taste)" when there's no amount. */
export function amountText(u: ShoppingUse): string {
  const q = u.q || 'Some';
  return u.note ? `${q} (${u.note})` : q;
}

export interface ShoppingItem {
  key: string;
  name: string;
  uses: ShoppingUse[];
  /** "1 head for Chicken Adobo, 4 cloves for Garlic Butter Salmon" */
  forLine: string;
  aisle: Aisle;
}

export interface AisleGroup {
  aisle: Aisle;
  items: ShoppingItem[];
}

/**
 * Merges ingredients across the week's recipes, keeping track of what each is
 * for. Names are cleaned first (lib/ingredients.ts), so "salt, to taste" and
 * "salt and pepper" both add to Salt. Sorted by aisle, then name.
 */
export function buildShoppingList(recipes: Recipe[]): ShoppingItem[] {
  const groups = new Map<string, { name: string; uses: ShoppingUse[] }>();
  for (const r of recipes) {
    for (const i of r.ingredients) {
      if (!i.name.trim()) continue;
      for (const clean of splitIngredient(i.name)) {
        if (notBought(clean.name)) continue;
        const key = ingredientKey(clean.name);
        if (!groups.has(key)) groups.set(key, { name: clean.name, uses: [] });
        groups.get(key)!.uses.push({ q: i.q.trim(), note: clean.note, recipe: r.title, colour: tintFor(r.id) });
      }
    }
  }
  return [...groups.entries()]
    .map(([key, g]) => ({
      key,
      name: g.name,
      uses: g.uses,
      forLine: g.uses.map((u) => `${amountText(u)} for ${u.recipe}`).join(', '),
      aisle: aisleOf(g.name)
    }))
    .sort((a, b) => AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle) || a.key.localeCompare(b.key));
}

/** The list split into aisles, in walking order, skipping empty aisles. */
export function groupByAisle(items: ShoppingItem[]): AisleGroup[] {
  return AISLES.map((aisle) => ({ aisle, items: items.filter((i) => i.aisle === aisle) })).filter((g) => g.items.length > 0);
}

export const NOTE_TITLE = 'Grocery list for this week';

/**
 * The note for Apple Notes, as Markdown, laid out like the PDF: a title, the
 * week's meals, then the shopping list by aisle with "- [ ]" tick boxes.
 * Only the title and the two section names are headings; aisle names are
 * bold and items are normal-size text.
 */
export function notesMarkdown(items: ShoppingItem[], meals: Recipe[], summary: string): string {
  const mealLines = meals.map((r) => `- ${r.title} · ${metaLine(r)}`);
  const aisles = groupByAisle(items).map((g) => [`**${g.aisle}**`, ...g.items.map((i) => `- [ ] ${i.name} — ${i.forLine}`)].join('\n'));
  return [`# ${NOTE_TITLE}`, summary, '', '## Meals', ...mealLines, '', '## Shopping list', aisles.join('\n\n'), ''].join('\n');
}
