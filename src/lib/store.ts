import { useEffect, useSyncExternalStore } from 'react';
import { get, set } from 'idb-keyval';
import type { ExtraItem, PlanEntry, Recipe } from '../types';
import { SEED_RECIPES, SEED_WEEK } from '../data/seed';

// Recipes, the week plan and your own shopping items are saved on Cookmark's
// server, so your laptop and phone see the same ones.
//
// This device also keeps a copy (IndexedDB), for two reasons: the app opens
// straight away while the server wakes up, and it keeps working in a shop with
// no signal. Every change shows immediately, goes on a "not sent yet" list,
// and is sent in the background. If sending fails because there's no
// connection it stays on the list and is tried again later.

const COPY_KEY = 'cookmark:copy';
// Before the app went online, recipes were saved in each browser under this key.
// If this browser still has some, the app offers to move them.
const OLD_KEY = 'cookmark:v1';
const MOVED_KEY = 'cookmark:v1:moved';

/** How long "Undo" works after deleting a recipe, before the server is told. */
export const UNDO_MS = 8000;
const RETRY_MS = 15000;

export type Status = 'loading' | 'login' | 'ready' | 'offline';

/** Changes made here that the server doesn't have yet. */
interface Unsent {
  recipes: string[];
  /** Recipe id, and when to delete it (left a few seconds for Undo). */
  deletes: Record<string, number>;
  plan: boolean;
  extras: boolean;
}

interface State {
  status: Status;
  recipes: Recipe[];
  plan: PlanEntry[];
  extras: ExtraItem[];
  unsent: Unsent;
  /** The last try to reach the server failed; this device's copy is showing. */
  noConnection: boolean;
  busy: boolean;
  error: string;
  oldRecipes: Recipe[];
}

const NOTHING: Unsent = { recipes: [], deletes: {}, plan: false, extras: false };
let state: State = { status: 'loading', recipes: [], plan: [], extras: [], unsent: NOTHING, noConnection: false, busy: false, error: '', oldRecipes: [] };
const listeners = new Set<() => void>();
/** Goes up with every change, so a slow answer from the server can't undo something newer. */
let version = 0;
let hasCopy = false;

let copying = 0;
function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  if (state.status !== 'ready' || !(patch.recipes || patch.plan || patch.extras || patch.unsent)) return;
  window.clearTimeout(copying);
  copying = window.setTimeout(keepCopy, 30);
}
function keepCopy() {
  const { recipes, plan, extras, unsent } = state;
  // Storage full or blocked: the app still works, just not offline.
  set(COPY_KEY, { recipes, plan, extras, unsent }).catch(() => {});
}

// --- Talking to the server --------------------------------------------------

class LoginNeeded extends Error {}
/** The server got the request and said no (as opposed to not being reachable). */
class Refused extends Error {}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: init?.body ? { 'Content-Type': 'application/json' } : undefined });
  if (res.status === 401) throw new LoginNeeded();
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data as T;
  const message = data?.error || `the server answered ${res.status}`;
  throw res.status >= 400 && res.status < 500 ? new Refused(message) : new Error(message);
}
const put = <T>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body: JSON.stringify(body) });

interface ServerData {
  recipes: Recipe[];
  plan: PlanEntry[];
  extras: ExtraItem[];
  fresh: boolean;
}

let lastPull = 0;
let pulling: Promise<void> | null = null;

/** Gets the latest from the server, keeping any changes made here that it doesn't have yet. */
function pull(): Promise<void> {
  pulling ??= doPull().finally(() => (pulling = null));
  return pulling;
}
async function doPull() {
  update({ busy: true });
  try {
    let data: ServerData;
    let seen: number;
    do {
      seen = version;
      data = await api<ServerData>('/api/data');
      if (data.fresh) {
        // First time ever: start with the sample recipes.
        for (const r of SEED_RECIPES) await put(`/api/recipes/${r.id}`, r);
        await put('/api/week', SEED_WEEK);
        await api('/api/setup-done', { method: 'POST' });
        data = await api<ServerData>('/api/data');
      }
    } while (seen !== version); // something changed meanwhile: ask again
    const { unsent } = state;
    const mine = new Map(state.recipes.filter((r) => unsent.recipes.includes(r.id)).map((r) => [r.id, r]));
    const recipes = data.recipes.filter((r) => !(r.id in unsent.deletes) && !mine.has(r.id));
    update({
      status: 'ready',
      noConnection: false,
      recipes: [...mine.values(), ...recipes].sort((a, b) => b.createdAt - a.createdAt),
      plan: unsent.plan ? state.plan : data.plan,
      extras: unsent.extras ? state.extras : data.extras
    });
    hasCopy = true;
    lastPull = Date.now();
    update({ oldRecipes: await findOldRecipes(data.recipes) });
    push();
  } catch (e) {
    if (e instanceof LoginNeeded) update({ status: 'login' });
    else {
      update(hasCopy ? { noConnection: true } : { status: 'offline', noConnection: true });
      window.clearTimeout(retry);
      if (hasCopy) retry = window.setTimeout(pull, RETRY_MS);
    }
  } finally {
    update({ busy: false });
  }
}

let pushing = false;
let retry = 0;

/** Sends what the server doesn't have yet, one thing at a time and in order. */
async function push() {
  if (pushing || state.status !== 'ready') return;
  pushing = true;
  window.clearTimeout(retry);
  try {
    while (await sendNext());
    if (state.noConnection) update({ noConnection: false });
  } catch (e) {
    if (e instanceof LoginNeeded) update({ status: 'login' });
    else {
      update({ noConnection: true });
      retry = window.setTimeout(push, RETRY_MS);
    }
  } finally {
    pushing = false;
  }
}

const sent = (patch: Partial<Unsent>) => {
  version++;
  update({ unsent: { ...state.unsent, ...patch } });
};

/** Sends one change. False when there's nothing left to send right now. */
async function sendNext(): Promise<boolean> {
  const { unsent, plan, extras } = state;
  let undo: Partial<Unsent> = {};
  try {
    const id = unsent.recipes[0];
    if (id) {
      const others = () => state.unsent.recipes.filter((x) => x !== id);
      undo = { recipes: others() };
      const mine = state.recipes.find((r) => r.id === id);
      if (!mine) return sent({ recipes: others() }), true;
      const saved = await put<Recipe>(`/api/recipes/${id}`, mine);
      // Changed again while this was on its way? Then it stays on the list.
      if (state.recipes.find((r) => r.id === id) !== mine) return true;
      // Photos come back as server addresses, so swap in the saved copy.
      update({ recipes: state.recipes.map((r) => (r.id === id ? saved : r)) });
      return sent({ recipes: others() }), true;
    }
    if (unsent.plan) {
      undo = { plan: false };
      await put('/api/week', plan);
      if (state.plan === plan) sent({ plan: false });
      return true;
    }
    if (unsent.extras) {
      undo = { extras: false };
      await put('/api/extras', extras);
      if (state.extras === extras) sent({ extras: false });
      return true;
    }
    const [gone, due] = Object.entries(unsent.deletes).sort((a, b) => a[1] - b[1])[0] ?? [];
    if (!gone || !due) return false;
    if (due > Date.now()) {
      window.setTimeout(push, due - Date.now() + 50);
      return false;
    }
    undo = { deletes: without(unsent.deletes, gone) };
    await api(`/api/recipes/${gone}`, { method: 'DELETE' });
    sent({ deletes: without(state.unsent.deletes, gone) });
    return true;
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    // The server won't take this change, so stop trying and show what it has.
    sent(undo);
    update({ error: `Couldn’t save that change: ${e.message} Showing what was saved.` });
    lastPull = 0;
    window.setTimeout(pull, 0);
    return true;
  }
}
function without<T>(o: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _, ...rest } = o;
  return rest;
}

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

// --- Starting up, and staying up to date --------------------------------------

let started = false;
async function start() {
  if (started) return;
  started = true;
  const copy = await get<Pick<State, 'recipes' | 'plan' | 'extras' | 'unsent'>>(COPY_KEY).catch(() => undefined);
  if (copy?.recipes) {
    hasCopy = true;
    update({ ...copy, unsent: { ...NOTHING, ...copy.unsent }, status: 'ready' });
  }
  await pull();
  // Coming back to the app after a while: another device may have changed things.
  const refresh = () => {
    if (document.visibilityState !== 'visible' || state.status === 'login') return;
    if (state.noConnection || Date.now() - lastPull > 30000) pull();
  };
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('online', () => pull());
  // Closing the app: save this device's copy now rather than in a moment.
  window.addEventListener('pagehide', () => state.status === 'ready' && keepCopy());
}

// --- What the screens can do --------------------------------------------------

/** Makes a change here now, and lists it to be sent. */
function change(patch: Partial<State>, unsent: Partial<Unsent>) {
  version++;
  update({ ...patch, unsent: { ...state.unsent, ...unsent } });
  push();
}
const listed = (id: string) => [...new Set([...state.unsent.recipes, id])];

export const actions = {
  retry: () => {
    if (!hasCopy) update({ status: 'loading' });
    return pull();
  },
  clearError: () => update({ error: '' }),

  /** Adds a recipe, or saves changes to one. */
  saveRecipe(r: Recipe) {
    const exists = state.recipes.some((x) => x.id === r.id);
    change(
      { recipes: exists ? state.recipes.map((x) => (x.id === r.id ? r : x)) : [r, ...state.recipes] },
      { recipes: listed(r.id), deletes: without(state.unsent.deletes, r.id) }
    );
  },

  /** Changes a few fields of a saved recipe, such as its notes. */
  patchRecipe(id: string, patch: Partial<Recipe>) {
    const r = state.recipes.find((x) => x.id === id);
    if (r) actions.saveRecipe({ ...r, ...patch });
  },

  /** Deletes a recipe. Returns a function that brings it back. */
  deleteRecipe(id: string): () => void {
    const { recipes, plan } = state;
    const gone = recipes.find((r) => r.id === id);
    const planned = plan.some((p) => p.id === id);
    change(
      { recipes: recipes.filter((r) => r.id !== id), plan: planned ? plan.filter((p) => p.id !== id) : plan },
      { deletes: { ...state.unsent.deletes, [id]: Date.now() + UNDO_MS }, recipes: state.unsent.recipes.filter((x) => x !== id), plan: state.unsent.plan || planned }
    );
    return () => {
      if (!gone) return;
      change({ recipes: [...state.recipes, gone].sort((a, b) => b.createdAt - a.createdAt) }, { deletes: without(state.unsent.deletes, id), recipes: listed(id) });
      if (planned) actions.savePlan([...state.plan, plan.find((p) => p.id === id)!]);
    };
  },

  savePlan: (plan: PlanEntry[]) => change({ plan }, { plan: true }),
  saveExtras: (extras: ExtraItem[]) => change({ extras }, { extras: true }),

  async login(password: string): Promise<string> {
    try {
      await api('/api/login', { method: 'POST', body: JSON.stringify({ password }) });
    } catch (e) {
      return e instanceof LoginNeeded ? 'That password isn’t right.' : e instanceof Refused ? e.message : 'Couldn’t reach Cookmark. Check your connection and try again.';
    }
    update({ status: hasCopy ? 'ready' : 'loading' });
    await pull();
    return '';
  },

  /** Uploads the recipes this browser saved before the app went online. */
  async moveOldRecipes() {
    for (const r of state.oldRecipes) await put(`/api/recipes/${r.id}`, r);
    await set(MOVED_KEY, true);
    update({ oldRecipes: [] });
    await pull();
  },
  async skipOldRecipes() {
    await set(MOVED_KEY, true);
    update({ oldRecipes: [] });
  }
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useCookmark() {
  useEffect(() => void start(), []);
  return useSyncExternalStore(subscribe, () => state);
}
