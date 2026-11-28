import type { Recipe } from '../types';
import { tintFor } from './recipe';
import { AISLES, aisleOf, type Aisle } from './aisles';

export interface ShoppingUse {
  q: string;
  recipe: string;
  colour: string;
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

/** Merges ingredients across the week's recipes, keeping track of what each is for. Sorted by aisle, then name. */
export function buildShoppingList(recipes: Recipe[]): ShoppingItem[] {
  const groups = new Map<string, { name: string; uses: ShoppingUse[] }>();
  for (const r of recipes) {
    for (const i of r.ingredients) {
      const key = i.name.trim().toLowerCase();
      if (!key) continue;
      if (!groups.has(key)) {
        groups.set(key, { name: i.name.charAt(0).toUpperCase() + i.name.slice(1), uses: [] });
      }
      groups.get(key)!.uses.push({ q: i.q || 'Some', recipe: r.title, colour: tintFor(r.id) });
    }
  }
  return [...groups.entries()]
    .map(([key, g]) => ({
      key,
      name: g.name,
      uses: g.uses,
      forLine: g.uses.map((u) => `${u.q} for ${u.recipe}`).join(', '),
      aisle: aisleOf(key)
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
