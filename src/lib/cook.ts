import type { Ingredient } from '../types';

// Helpers for cook mode: the timers in a step, and which ingredients it uses.

export interface StepTimer {
  /** "12 min" */
  label: string;
  seconds: number;
}

const TIME = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*\d+(?:\.\d+)?)?\s*-?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b(?:\s*(?:and\s+)?(\d+)\s*(?:minutes?|mins?)\b)?/gi;

/** The times in a step. "15 to 20 minutes" gives 15, so you check before it's overdone. */
export function findTimers(text: string): StepTimer[] {
  const out = new Map<number, StepTimer>();
  for (const [, n, unit, extra] of text.matchAll(TIME)) {
    const u = unit[0].toLowerCase();
    const seconds = Math.round(Number(n) * (u === 'h' ? 3600 : u === 'm' ? 60 : 1)) + (u === 'h' && extra ? Number(extra) * 60 : 0);
    if (seconds < 20 || seconds > 24 * 3600) continue;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    out.set(seconds, { seconds, label: [h && `${h} hr`, m && `${m} min`, s && `${s} sec`].filter(Boolean).join(' ') });
  }
  return [...out.values()];
}

// Words too general to say which ingredient a step means.
const VAGUE = new Set(
  'a and of or the to taste for fresh dried ground large small medium low high reduced sodium salted unsalted boneless skinless plain raw cooked cold warm hot boiling light dark extra virgin finely clove cloves breast thigh fillet powder sauce oil juice seed leaf stock water paste flake white black red green brown yellow whole chopped diced sliced minced grated optional'.split(' ')
);
const stem = (w: string) => w.replace(/(?:oes|es|s)$/, (e) => (e === 'oes' ? 'o' : ''));
const words = (s: string) => (s.toLowerCase().match(/[a-zà-ÿ]+/g) ?? []).map(stem);

/** The ingredients a step mentions by name. */
export function ingredientsIn(step: string, list: Ingredient[]): Ingredient[] {
  const said = words(step);
  const has = new Set(said);
  const text = ` ${said.join(' ')} `;
  const seen = new Set<string>();
  return list.filter((i) => {
    const own = words(i.name.replace(/\([^)]*\)/g, ' ').split(',')[0]);
    if (!own.length) return false;
    const telling = own.filter((w) => !VAGUE.has(w) && w.length > 2);
    // "onion powder" is only meant when the step says so, not when it says "onion".
    const product = /^(?:powder|sauce|paste|stock|oil|vinegar|juice|flour)$/.test(own.at(-1)!);
    const hit = product ? text.includes(` ${own.slice(-2).join(' ')} `) : telling.length ? telling.some((w) => has.has(w)) : text.includes(` ${own.join(' ')} `);
    const id = `${i.group ?? ''}|${i.q}|${i.name}`;
    if (!hit || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
