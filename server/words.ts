// Small helpers for comparing words, shared by the checks.

const FRACTIONS: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8'
};

/** Lower case, simple fractions, no punctuation, single spaces: so small differences in typing don't matter. */
export function normalise(s: string): string {
  return s
    .replace(/[½⅓⅔¼¾⅕⅛⅜⅝⅞]/g, (f) => ` ${FRACTIONS[f]} `)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/⁄/g, '/')
    .toLowerCase()
    .replace(/(\d)(\p{L})/gu, '$1 $2')
    .replace(/(\d)\.(?=\d)/g, '$1_')
    .replace(/[^\p{L}\p{N}/_]+/gu, ' ')
    .replace(/_/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "limes" and "lime", "tomatoes" and "tomato", "berries" and "berry" each become the same word. */
export const stem = (w: string) => w.replace(/ies$/, 'y').replace(/s$/, '').replace(/e$/, '');
