import type { Recipe } from '../types';
import { tintFor } from './recipe';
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

/**
 * The list for Apple Notes: a short "Groceries" title line (Notes makes the
 * first line the note's title), then plain lines at normal text size, one
 * ingredient per line under each aisle, so Notes' checklist button turns
 * each line into a tick box.
 *
 * "md" writes the same list as Markdown ("- [ ]" lines, bold aisle names,
 * no big # headings), in case Notes turns those into tick boxes by itself.
 */
export function checklistText(items: ShoppingItem[], format: 'txt' | 'md' = 'txt'): string {
  const md = format === 'md';
  const sections = groupByAisle(items).map((g) =>
    [md ? `**${g.aisle}**` : g.aisle, ...g.items.map((i) => `${md ? '- [ ] ' : ''}${i.name} — ${i.forLine}`)].join('\n')
  );
  return 'Groceries\n\n' + sections.join('\n\n') + '\n';
}
