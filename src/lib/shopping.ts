import type { Recipe } from '../types';
import { metaLine, tintFor } from './recipe';
import { AISLES, aisleOf, type Aisle } from './aisles';
import { ingredientKey, notBought, splitIngredient } from './ingredients';

export interface ShoppingUse {
  q: string;
  /** What was taken out of the name when cleaning it, e.g. "to taste" or "for sauce". */
  note: string;
  recipeId: string;
  recipe: string;
  colour: string;
}

/** One dish's share of an ingredient, with the dish named once. */
export interface DishAmount {
  recipe: string;
  colour: string;
  /** "1 tsp (for rice) + 2 tsp", or "Some (to taste, for sauce)". */
  amounts: string;
}

/** "1 tbsp (finely chopped)", or "Some (to taste)" when there's no amount. */
export function amountText(u: ShoppingUse): string {
  const q = u.q || 'Some';
  return u.note ? `${q} (${u.note})` : q;
}

/**
 * Combines one dish's uses of an ingredient. Amounts are joined with " + "
 * (not added up: the units differ). Uses without an amount merge into a
 * single "some", with their notes combined and repeats removed.
 */
function combineAmounts(uses: ShoppingUse[]): string {
  const parts = uses.filter((u) => u.q).map(amountText);
  const loose = uses.filter((u) => !u.q);
  if (loose.length) {
    const notes = [...new Set(loose.flatMap((u) => u.note.split(', ')).filter(Boolean))];
    const some = parts.length ? 'some' : 'Some';
    parts.push(notes.length ? `${some} (${notes.join(', ')})` : some);
  }
  return parts.join(' + ');
}

/** Groups uses by dish (by recipe id, so a recipe saved twice stays separate), in first-seen order. */
function perDish(uses: ShoppingUse[]): DishAmount[] {
  const byId = new Map<string, ShoppingUse[]>();
  for (const u of uses) byId.set(u.recipeId, [...(byId.get(u.recipeId) ?? []), u]);
  return [...byId.values()].map((us) => ({ recipe: us[0].recipe, colour: us[0].colour, amounts: combineAmounts(us) }));
}

export interface ShoppingItem {
  key: string;
  name: string;
  uses: ShoppingUse[];
  /** Each dish once, with its amounts combined. */
  perDish: DishAmount[];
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
        groups.get(key)!.uses.push({ q: i.q.trim(), note: clean.note, recipeId: r.id, recipe: r.title, colour: tintFor(r.id) });
      }
    }
  }
  return [...groups.entries()]
    .map(([key, g]) => {
      const dishes = perDish(g.uses);
      return {
        key,
        name: g.name,
        uses: g.uses,
        perDish: dishes,
        forLine: dishes.map((d) => `${d.amounts} for ${d.recipe}`).join(', '),
        aisle: aisleOf(g.name)
      };
    })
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
