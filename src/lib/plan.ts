import type { PlanEntry, Recipe } from '../types';

// The week plan: which meals, on which day, for how many.

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Today, counting from 0 for Monday. */
export const today = () => (new Date().getDay() + 6) % 7;

export interface Meal {
  recipe: Recipe;
  day: number | null;
  /** How many servings you're making. */
  makes: number;
  /** What to multiply the recipe's amounts by. */
  factor: number;
}

/** A recipe that doesn't say how many it serves counts as one batch. */
export const baseServings = (r: Recipe) => r.servings || 1;

/** The planned meals in day order, with "any day" ones last. */
export function mealsOf(plan: PlanEntry[], recipes: Recipe[]): Meal[] {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  return plan
    .flatMap((p) => {
      const recipe = byId.get(p.id);
      if (!recipe) return [];
      const makes = p.servings ?? baseServings(recipe);
      return [{ recipe, day: p.day, makes, factor: makes / baseServings(recipe) }];
    })
    .sort((a, b) => (a.day ?? 7) - (b.day ?? 7));
}

/** Gives each "any day" meal a free day, starting from today. */
export function spreadOut(plan: PlanEntry[], from = today()): PlanEntry[] {
  const taken = new Set(plan.map((p) => p.day));
  const free = [...Array(7).keys()].map((n) => (from + n) % 7).filter((d) => !taken.has(d));
  return plan.map((p) => (p.day === null ? { ...p, day: free.shift() ?? null } : p));
}

/** "serves 4", or "makes 1 batch" when the recipe never said. */
export function makesText(r: Recipe, makes = baseServings(r)): string {
  return r.servings ? `serves ${makes}` : `${makes} ${makes === 1 ? 'batch' : 'batches'}`;
}
