import type { ImportDraft, Tag } from '../types';

// Recipes you've started but not saved: what was read from a link, and what
// you've changed in the form. Kept in this browser until you press Save or
// Cancel, because iPhone Safari reloads the page when you leave to check the
// video, and reading a link again takes a minute and costs AI credit.

/** Everything in the recipe form, as typed. */
export interface FormFields {
  title: string;
  creator: string;
  link: string;
  minutes: string;
  servings: string;
  tags: Tag[];
  photos: string[];
  ingredients: string;
  steps: string;
  nutrition: Record<string, string>;
  allergens: string;
}

/** The "Add a recipe" screen: what's in its boxes and what was read. */
export interface AddFields {
  mode: 'import' | 'manual';
  link: string;
  text: string;
  draft: ImportDraft | null;
}

interface Unfinished {
  at: number;
  add?: AddFields;
  form?: FormFields;
}

const PREFIX = 'cookmark:unfinished:';
const STALE_MS = 2 * 24 * 3600 * 1000;
// Also held here, for browsers that block storage or have run out of it.
const held = new Map<string, Unfinished>();

const drop = (key: string) => {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Storage blocked: nothing was kept there either.
  }
};
const write = (key: string, u: Unfinished) => {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(u));
    return true;
  } catch {
    return false;
  }
};

/** What was left unfinished under this name, if it's from the last two days. */
export function unfinished(key: string): Unfinished | null {
  let u = held.get(key) ?? null;
  if (!u) {
    try {
      u = JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') as Unfinished | null;
    } catch {
      return null;
    }
  }
  if (!u || Date.now() - u.at < STALE_MS) return u;
  forget(key);
  return null;
}

export function keep(key: string, change: Omit<Partial<Unfinished>, 'at'>) {
  const u: Unfinished = { ...unfinished(key), ...change, at: Date.now() };
  held.set(key, u);
  if (write(key, u)) return;
  // Out of room, most likely because of the photos. The words matter more.
  const light = (photos: string[]) => photos.filter((p) => !p.startsWith('data:'));
  const words: Unfinished = {
    ...u,
    ...(u.form ? { form: { ...u.form, photos: light(u.form.photos) } } : {}),
    ...(u.add?.draft ? { add: { ...u.add, draft: { ...u.add.draft, photos: light(u.add.draft.photos) } } } : {})
  };
  if (!write(key, words)) drop(key);
}

export function forget(key: string) {
  held.delete(key);
  drop(key);
}
