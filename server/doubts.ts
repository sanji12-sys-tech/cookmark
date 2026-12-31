import type { ImportDraft } from '../src/types';
import { disagreements, type Reading } from './screenshots';

export interface Unsure {
  ingredients: ImportDraft['ingredients'];
  /** Named by the AI, but not found in any source. */
  dropped?: string[];
  /** The AI's guess for words that don't clearly mean it, e.g. a foreign or misheard word. */
  unproven?: { name: string; quote: string }[];
  /** Foods the creator mentions that aren't among the ingredients. */
  mentioned?: string[];
  /** Foods the creator doesn't name, in their words: "fresh veggies". */
  general?: string[];
  /** In the creator's list, but skipped by the AI. */
  missed?: string[];
  shots?: Reading | null;
  /** Copied without the AI. */
  plain?: boolean;
}

// Nobody measures these, so a missing amount isn't worth a warning.
const NO_AMOUNT_NEEDED = /\bsalt\b|\b(?:black|white|cracked|ground) pepper\b|^pepper\b|\bto (?:taste|serve|top|garnish|finish)\b|\bgarnish\b|\bfor serving\b|\boptional\b|\bspray\b/i;

/** Everything about the ingredients that isn't certain, in plain words. Empty when all of it is clear. */
export function doubts({ ingredients, dropped = [], unproven = [], mentioned = [], general = [], missed = [], shots, plain }: Unsure): string[] {
  if (!ingredients.length) return [];
  const out: string[] = [];
  const from = new Set(ingredients.map((i) => i.from));
  if (general.length) out.push(`The creator only says ${general.map((g) => `“${g}”`).join(' and ')} and doesn’t write down which. Watch the video for them, then add them to the list.`);
  if (from.has('captions')) out.push('Some of these were spoken in the video, not written down, so a word may be misheard or missing.');
  if (from.size === 1 && from.has('viewer-comment')) out.push('These come from a viewer’s comment, not from the creator.');
  const bare = ingredients.filter((i) => !i.q && !NO_AMOUNT_NEEDED.test(`${i.name} | ${i.group ?? ''}`)).map((i) => i.name);
  if (bare.length > 4 && !ingredients.some((i) => i.q)) out.push('No amounts were found for any of the ingredients.');
  else if (bare.length) out.push(`No amount was found for: ${bare.join('; ')}.`);
  if (shots && from.has('screenshot')) {
    const { check, onlySecond } = disagreements(ingredients.filter((i) => i.from === 'screenshot'), shots);
    if (check.length) out.push(`Hard to read in your screenshots: ${check.join('; ')}.`);
    if (onlySecond.length) out.push(`Might also be in your screenshots: ${onlySecond.join('; ')}.`);
    if (/\[unclear\]/i.test(shots.text)) out.push('Some words in your screenshots couldn’t be read, so an ingredient or amount may be missing.');
  }
  const skipped = missed.filter((m) => !unproven.some((u) => m.includes(u.quote) || u.quote.includes(m))); // said once is enough
  if (skipped.length) out.push(`Also in the creator’s list, but not added: ${skipped.join('; ')}.`);
  if (unproven.length) out.push(`Not added, because it isn’t certain what these words mean: ${unproven.map((u) => `“${u.quote}” (maybe ${u.name})`).join('; ')}.`);
  if (mentioned.length) out.push(`Mentioned, but not in the list below: ${mentioned.join('; ')}. Add any that belong.`);
  if (dropped.length) out.push(`Left out because the source doesn’t mention them: ${dropped.join('; ')}.`);
  if (plain) out.push('The ingredients were copied without AI, so a line may have been missed.');
  return out;
}
