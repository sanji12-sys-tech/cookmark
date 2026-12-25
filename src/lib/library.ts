import type { Recipe, Tag } from '../types';
import { isHighProtein } from './recipe';

// Finding recipes: search words, filters and sorting.

export type Filter = 'favourite' | 'quick' | 'protein' | Tag;

export const FILTERS: { id: Filter; label: string }[] = [
  { id: 'favourite', label: 'Favourites' },
  { id: 'quick', label: '30 min or less' },
  { id: 'protein', label: 'High protein' },
  { id: 'filipino', label: 'Filipino' },
  { id: 'rice', label: 'Best with rice' },
  { id: 'beef', label: 'Beef' },
  { id: 'mealprep', label: 'Meal prep' }
];

export const SORTS = {
  newest: 'Newest first',
  quickest: 'Quickest first',
  protein: 'Most protein first',
  overdue: 'Not cooked lately',
  name: 'A to Z'
};
export type Sort = keyof typeof SORTS;

export interface Finding {
  query: string;
  filters: Filter[];
  sort: Sort;
}

const passes = (r: Recipe, f: Filter) =>
  f === 'favourite' ? !!r.favourite : f === 'quick' ? r.minutes > 0 && r.minutes <= 30 : f === 'protein' ? isHighProtein(r) : r.tags.includes(f);

const ORDER: Record<Sort, (a: Recipe, b: Recipe) => number> = {
  newest: (a, b) => b.createdAt - a.createdAt,
  quickest: (a, b) => (a.minutes || 9999) - (b.minutes || 9999),
  protein: (a, b) => (b.nutrition?.protein ?? -1) - (a.nutrition?.protein ?? -1),
  overdue: (a, b) => (a.lastCooked ?? 0) - (b.lastCooked ?? 0),
  name: (a, b) => a.title.localeCompare(b.title)
};

/** Recipes that match every search word and every filter: "chicken garlic" finds dishes with both. */
export function findRecipes(recipes: Recipe[], { query, filters, sort }: Finding): Recipe[] {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  return recipes
    .filter((r) => {
      if (!filters.every((f) => passes(r, f))) return false;
      const text = [r.title, r.creator, r.notes ?? '', ...r.ingredients.map((i) => i.name)].join('\n').toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort(ORDER[sort]);
}
