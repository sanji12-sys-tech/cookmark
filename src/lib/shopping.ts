import type { Recipe } from '../types';
import { tintFor } from './recipe';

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
}

/** Merges ingredients across the week's recipes, keeping track of what each is for. */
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
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, g]) => ({
      key,
      name: g.name,
      uses: g.uses,
      forLine: g.uses.map((u) => `${u.q} for ${u.recipe}`).join(', ')
    }));
}

/** One ingredient per line, so Apple Notes' checklist button turns each into a tick box. */
export function checklistText(items: ShoppingItem[]): string {
  return 'Groceries this week\n\n' + items.map((i) => `${i.name} — ${i.forLine}`).join('\n');
}
