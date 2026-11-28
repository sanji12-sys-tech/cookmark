import { useCallback, useEffect, useRef, useState } from 'react';
import { get, set } from 'idb-keyval';
import type { Recipe } from '../types';
import { SEED_RECIPES, SEED_WEEK } from '../data/seed';

// Recipes and the week plan are saved on Cookmark's server, so your laptop
// and phone see the same ones. Changes show straight away and are sent to the
// server in the background; if saving fails, you see a message and the app
// reloads what the server has.
//
// Before the app went online, recipes were saved in each browser (IndexedDB,
// key below). If this browser still has some, the app offers to move them.

const OLD_KEY = 'cookmark:v1';
const MOVED_KEY = 'cookmark:v1:moved';

export type Status = 'loading' | 'login' | 'ready' | 'offline';

class LoginNeeded extends Error {}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined
  });
  if (res.status === 401) throw new LoginNeeded();
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

const put = (path: string, body: unknown) => api<unknown>(path, { method: 'PUT', body: JSON.stringify(body) });

/** Recipes saved only in this browser from before, that the server doesn't have yet. */
async function findOldRecipes(onServer: Recipe[]): Promise<Recipe[]> {
  try {
    if (await get(MOVED_KEY)) return [];
    const old = await get<{ recipes: Recipe[] }>(OLD_KEY);
    const have = new Set(onServer.map((r) => r.id));
    return (old?.recipes ?? []).filter((r) => !r.sample && !have.has(r.id));
  } catch {
    return [];
  }
}

export function useCookmark() {
  const [status, setStatus] = useState<Status>('loading');
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [week, setWeek] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [oldRecipes, setOldRecipes] = useState<Recipe[]>([]);
  const weekRef = useRef<string[]>([]);

  const reload = useCallback(async () => {
    try {
      let data = await api<{ recipes: Recipe[]; week: string[]; fresh: boolean }>('/api/data');
      if (data.fresh) {
        // First time ever: start with the sample recipes, like before.
        for (const r of SEED_RECIPES) await put(`/api/recipes/${r.id}`, r);
        await put('/api/week', SEED_WEEK);
        await api('/api/setup-done', { method: 'POST' });
        data = await api('/api/data');
      }
      setRecipes(data.recipes);
      setWeek(data.week);
      weekRef.current = data.week;
      setStatus('ready');
      setOldRecipes(await findOldRecipes(data.recipes));
    } catch (e) {
      setStatus(e instanceof LoginNeeded ? 'login' : 'offline');
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  /** Runs a save; if it fails, says so and reloads what the server has. */
  const save = useCallback(
    (work: () => Promise<unknown>) => {
      work().catch((e) => {
        if (e instanceof LoginNeeded) {
          setStatus('login');
          return;
        }
        setError(`Couldn’t save that change: ${e instanceof Error ? e.message : 'no connection'}. Showing what was saved.`);
        reload();
      });
    },
    [reload]
  );

  const saveWeek = useCallback(
    (next: string[]) => {
      weekRef.current = next;
      setWeek(next);
      save(() => put('/api/week', next));
    },
    [save]
  );

  /** Saves a recipe; photos come back as server addresses, so swap in the saved copy. */
  const saveRecipe = useCallback(
    (r: Recipe) =>
      save(async () => {
        const saved = (await put(`/api/recipes/${r.id}`, r)) as Recipe;
        setRecipes((rs) => rs.map((x) => (x.id === saved.id ? saved : x)));
      }),
    [save]
  );

  const addRecipe = useCallback(
    (r: Recipe) => {
      setRecipes((rs) => [r, ...rs]);
      saveRecipe(r);
    },
    [saveRecipe]
  );
  const updateRecipe = useCallback(
    (r: Recipe) => {
      setRecipes((rs) => rs.map((x) => (x.id === r.id ? r : x)));
      saveRecipe(r);
    },
    [saveRecipe]
  );
  const deleteRecipe = useCallback(
    (id: string) => {
      setRecipes((rs) => rs.filter((x) => x.id !== id));
      save(() => api(`/api/recipes/${id}`, { method: 'DELETE' }));
      if (weekRef.current.includes(id)) saveWeek(weekRef.current.filter((x) => x !== id));
    },
    [save, saveWeek]
  );
  const toggleWeek = useCallback(
    (id: string) => {
      const w = weekRef.current;
      saveWeek(w.includes(id) ? w.filter((x) => x !== id) : [...w, id]);
    },
    [saveWeek]
  );

  const login = useCallback(
    async (password: string): Promise<string> => {
      try {
        await api('/api/login', { method: 'POST', body: JSON.stringify({ password }) });
      } catch (e) {
        return e instanceof LoginNeeded ? 'That password isn’t right.' : e instanceof Error ? e.message : 'Couldn’t log in.';
      }
      setStatus('loading');
      await reload();
      return '';
    },
    [reload]
  );

  /** Uploads the recipes this browser saved before the app went online. */
  const moveOldRecipes = useCallback(async () => {
    for (const r of oldRecipes) {
      const saved = (await put(`/api/recipes/${r.id}`, r)) as Recipe;
      setRecipes((rs) => [saved, ...rs.filter((x) => x.id !== saved.id)]);
    }
    await set(MOVED_KEY, true);
    setOldRecipes([]);
  }, [oldRecipes]);

  const skipOldRecipes = useCallback(async () => {
    await set(MOVED_KEY, true);
    setOldRecipes([]);
  }, []);

  return {
    status,
    recipes,
    week,
    error,
    clearError: () => setError(''),
    oldRecipes,
    moveOldRecipes,
    skipOldRecipes,
    login,
    retry: reload,
    addRecipe,
    updateRecipe,
    deleteRecipe,
    toggleWeek
  };
}
