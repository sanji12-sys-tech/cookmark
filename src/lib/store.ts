import { useCallback, useEffect, useRef, useState } from 'react';
import { get, set } from 'idb-keyval';
import type { Recipe } from '../types';
import { SEED_RECIPES, SEED_WEEK } from '../data/seed';

// Everything is saved in the browser (IndexedDB), so it survives refreshes.
// IndexedDB is used instead of localStorage because uploaded photos are big.

const KEY = 'cookmark:v1';

interface Saved {
  recipes: Recipe[];
  week: string[];
}

export function useCookmark() {
  const [recipes, setRecipes] = useState<Recipe[]>(SEED_RECIPES);
  const [week, setWeek] = useState<string[]>(SEED_WEEK);
  const [loaded, setLoaded] = useState(false);
  const skipSave = useRef(true);

  useEffect(() => {
    get<Saved>(KEY)
      .then((saved) => {
        if (saved) {
          setRecipes(saved.recipes);
          setWeek(saved.week);
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    set(KEY, { recipes, week } satisfies Saved).catch((err) => console.error('Could not save Cookmark data', err));
  }, [recipes, week, loaded]);

  const addRecipe = useCallback((r: Recipe) => setRecipes((rs) => [r, ...rs]), []);
  const updateRecipe = useCallback((r: Recipe) => setRecipes((rs) => rs.map((x) => (x.id === r.id ? r : x))), []);
  const deleteRecipe = useCallback((id: string) => {
    setRecipes((rs) => rs.filter((x) => x.id !== id));
    setWeek((w) => w.filter((x) => x !== id));
  }, []);
  const toggleWeek = useCallback(
    (id: string) => setWeek((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id])),
    []
  );

  return { recipes, week, loaded, addRecipe, updateRecipe, deleteRecipe, toggleWeek };
}
