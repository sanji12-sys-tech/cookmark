// Finds the recipe in a web page or in plain text, without AI. Most recipe
// sites include a hidden, machine-readable copy of the recipe (JSON-LD, made
// for Google), which gives the creator's exact ingredients and steps.

export interface PageRecipe {
  title: string;
  creator: string;
  image: string;
  ingredients: string[];
  steps: string[];
  minutes: number | null;
  servings: number | null;
}

export function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', eacute: 'é', ntilde: 'ñ' };
  const point = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => point(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => point(Number(d)))
    .replace(/&([a-z]+\d*);/gi, (m, n) => named[n.toLowerCase()] ?? m);
}

/**
 * Replaces everything from each `start` to the end that goes with it. Works
 * through the page once. (One pattern for "start, anything, end" re-reads the
 * whole page at every start, so a trick page could freeze the server for hours.)
 */
function swap(text: string, start: RegExp, endFor: (m: RegExpExecArray) => string, to: string): string {
  const ends = new Map<string, RegExp | null>();
  let out = '';
  let at = 0;
  start.lastIndex = 0;
  for (let m = start.exec(text); m; m = start.exec(text)) {
    const word = endFor(m);
    if (!ends.has(word)) ends.set(word, new RegExp(word, 'gi'));
    const end = ends.get(word);
    if (!end) continue;
    end.lastIndex = start.lastIndex;
    if (!end.exec(text)) {
      ends.set(word, null); // none left further on either
      if (word === '>') break;
      continue;
    }
    out += text.slice(at, m.index) + to;
    at = start.lastIndex = end.lastIndex;
  }
  return out + text.slice(at);
}

/** Every tag of one kind in a page, such as "meta", with where it ends. */
export function* tagsOf(html: string, name: string): Generator<{ tag: string; end: number }> {
  const start = new RegExp(`<${name}\\b`, 'gi');
  for (let m = start.exec(html); m; m = start.exec(html)) {
    const end = html.indexOf('>', start.lastIndex) + 1;
    if (!end) return;
    yield { tag: html.slice(m.index, end), end };
    start.lastIndex = end;
  }
}

/** The page's title and main picture, as its header gives them. */
export function pageHead(html: string): { title: string; image: string } {
  const [title] = tagsOf(html, 'title');
  let image = '';
  for (const { tag } of tagsOf(html, 'meta')) {
    if (/property=["']og:image["']/i.test(tag)) image ||= tag.match(/content=["']([^"']+)/i)?.[1] ?? '';
  }
  return { title: title ? decodeEntities(html.slice(title.end).split('<', 1)[0]) : '', image: decodeEntities(image) };
}

/** A page's readable text, one line per block. */
export function htmlToText(html: string): string {
  let s = swap(html, /<!--/g, () => '-->', '');
  s = swap(s, /<(script|style|noscript|svg|nav|header|footer|form)\b/gi, (m) => `</${m[1].toLowerCase()}>`, '\n');
  s = swap(s, /<(?:br|\/?(?:p|div|li|ul|ol|h\d|tr|section|article|table))\b/gi, () => '>', '\n');
  s = swap(s, /<\/?(?:a|b|i|em|strong|span|u|sup|sub|mark)\b/gi, () => '>', '');
  s = swap(s, /<(?=[^>])/g, () => '>', ' ');
  return decodeEntities(s)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

type Json = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const clean = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? htmlToText(String(v)).replace(/\n/g, ' ') : '');

/** "PT1H30M" → 90 */
export function isoMinutes(v: unknown): number | null {
  const m = String(v ?? '').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/);
  const n = m ? Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
  return n || null;
}

function instructions(v: unknown): string[] {
  return list(v).flatMap((s) => {
    if (typeof s === 'string') return htmlToText(s).split('\n');
    const o = s as Json;
    if (o.itemListElement) return instructions(o.itemListElement);
    return [clean(o.text) || clean(o.name)];
  }).filter(Boolean);
}

/** The recipe a page publishes in its JSON-LD, or null. */
export function findPageRecipe(html: string): PageRecipe | null {
  const queue: unknown[] = [];
  const close = /<\/script>/gi;
  for (const { tag, end } of tagsOf(html, 'script')) {
    if (!/application\/ld\+json/i.test(tag)) continue;
    close.lastIndex = end;
    const to = close.exec(html)?.index;
    if (to === undefined) break;
    try {
      queue.push(JSON.parse(html.slice(end, to)));
    } catch {
      // Some sites publish broken JSON; the page's text is used instead.
    }
  }
  while (queue.length) {
    const x = queue.shift();
    if (Array.isArray(x)) {
      queue.push(...x);
      continue;
    }
    if (!x || typeof x !== 'object') continue;
    const o = x as Json;
    if (list(o['@type']).includes('Recipe')) {
      const ingredients = list(o.recipeIngredient ?? o.ingredients).map(clean).filter(Boolean);
      if (ingredients.length) {
        const img = list(o.image)[0];
        const servings = Number(list(o.recipeYield).map(String).join(' ').match(/\d+/)?.[0]) || null;
        return {
          title: clean(o.name),
          creator: list(o.author).map((a) => clean((a as Json)?.name ?? a)).filter(Boolean)[0] ?? '',
          image: typeof img === 'string' ? img : String((img as Json)?.url ?? ''),
          ingredients,
          steps: instructions(o.recipeInstructions),
          minutes: isoMinutes(o.totalTime) ?? isoMinutes(o.cookTime),
          servings
        };
      }
    }
    queue.push(o['@graph'], o.mainEntity);
  }
  return null;
}

// --- Recipes written out as plain text --------------------------------------

const HEAD_ING = /^\W*(?:the\s+)?(?:full\s+)?(?:list of\s+)?ingredients?\b.{0,40}$/i;
// "RECIPE (Full Written Version)", "Here is the recipe and instructions!"
const HEAD_RECIPE = /^\W*(?:here(?:['’]s| is)\s+)?(?:the\s+)?(?:full\s+|written\s+)*recipe\b(?!s|\s+by).{0,40}$/i;
const HEAD_STEPS = /^\W*(?:method|directions?|instructions?|steps|preparation|how to make.{0,30})\b\W*$/i;
const HEAD_END =
  /^\W*(?:notes?|tips?|nutrition|macros|music|equipment|follow|subscribe|join|enjoy|affiliate|disclaimer|links?|chapters|timestamps|comments?|share|storage|related|social|my |special thanks|video|filmed|hosted|directed)\b.{0,80}$/i;
const ABOUT = /^\W*(?:serves|servings|makes|yields?|prep|cook|total)\b.*\d/i;
const AMOUNT = /(?:^|\s)(?:\d+(?:[./]\d+)?|[½⅓⅔¼¾⅛])\s*-?\s*(?:g|kg|ml|l|oz|lbs?|pounds?|cups?|c|tbsps?|tbs|tablespoons?|tsps?|teaspoons?|cloves?|pinch|cans?|tins?|bunch|slices?|sticks?|sprigs?|litres?|liters?)\b/i;
const NUMBERED_STEP = /^\d+\s*[.)]\s*(?=[a-z]).{20,}/i;

export const looksLikeIngredient = (line: string) =>
  line.length < 120 && !/https?:|@|#/.test(line) && !NUMBERED_STEP.test(line) && (AMOUNT.test(line) || /^\W*(?:\d|[½⅓⅔¼¾⅛])/.test(line) || /\bto taste\b/i.test(line));

/** How many lines of this text read like "2 tbsp soy sauce". */
export const ingredientLines = (text: string) => text.split('\n').filter((l) => looksLikeIngredient(l.trim())).length;

const tidyLine = (l: string) => l.replace(/^[\s•·●▪◦‣*–—-]+/, '').replace(/^\[\s?\]\s*/, '').trim();

export interface TextRecipe {
  /** Exactly as written, with the part of the dish it's for ("Diane sauce"), if any. */
  ingredients: { line: string; group: string }[];
  steps: string[];
  minutes: number | null;
  servings: number | null;
}

/**
 * Reads a written recipe out of plain text (a description, a comment, or
 * something pasted): the lines under "Ingredients" or "Recipe", then those
 * under "Method" or numbered 1, 2, 3. Lines are copied, never reworded.
 */
export function findTextRecipe(text: string): TextRecipe {
  const found = underHeadings(text);
  return found.ingredients.length ? found : underHeadings(withHeading(text));
}

/**
 * Short captions often go straight into the list. When 4 or more lines in a
 * row are clearly ingredients, this puts a heading above them. Anything around
 * the list is left out, since without a heading it can't be told apart.
 */
function withHeading(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // "0:45 Cook the rice" is a time in the video, and "3. Stir" a step.
  const sure = lines.map((l) => looksLikeIngredient(tidyLine(l)) && !/^\W*\d+(?::\d|\s*[.)]\s)/.test(l));
  let best: string[] = [];
  let count = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!sure[i]) continue;
    let end = i;
    // One short line between two sure ones is part of the list, like "Salt".
    while (sure[end + 1] || (sure[end + 2] && lines[end + 1].length < 40)) end += sure[end + 1] ? 1 : 2;
    const run = lines.slice(i, end + 1);
    const amounts = run.filter((l) => AMOUNT.test(l)).length;
    if (amounts >= 3 && run.length >= 4 && amounts > count) [best, count] = [run, amounts];
    i = end;
  }
  if (!best.length) return '';
  const method = lines.findIndex((l) => HEAD_STEPS.test(tidyLine(l)));
  return ['Ingredients', ...best, ...(method < 0 ? [] : lines.slice(method))].join('\n');
}

function underHeadings(text: string): TextRecipe {
  const none: TextRecipe = { ingredients: [], steps: [], minutes: null, servings: null };
  const out: TextRecipe = { ...none, ingredients: [], steps: [] };
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const items = lines.flatMap((l, n) => (looksLikeIngredient(tidyLine(l)) ? [n] : []));
  const spaced = items.filter((n) => !lines[n + 1]).length > items.length * 0.7;
  let part: 'ingredients' | 'steps' | null = null;
  let group = '';
  let misses = 0;
  let headed = false; // the line before this one was a heading
  for (let n = 0; n < lines.length; n++) {
    const line = tidyLine(lines[n]);
    if (!line) continue;
    if (HEAD_ING.test(line) || (HEAD_RECIPE.test(line) && !/https?:/.test(line) && !out.ingredients.length)) {
      part = 'ingredients';
      misses = 0;
      continue;
    }
    if (/^#\S/.test(line) && line.split(/\s+/).every((w) => w.startsWith('#'))) {
      if (out.ingredients.length) part = null; // hashtags close a caption
      continue;
    }
    if (HEAD_STEPS.test(line)) {
      if (out.ingredients.length) part = 'steps';
      continue;
    }
    if (ABOUT.test(line) && line.length < 120 && part !== 'steps') {
      out.servings ??= Number(line.match(/(?:serves|servings|makes|yields?)\D{0,5}(\d+)/i)?.[1]) || null;
      const t = line.match(/total[^\d]*(?:(\d+)\s*h\w*)?\s*(?:(\d+)\s*m)?/i);
      out.minutes ??= t ? Number(t[1] ?? 0) * 60 + Number(t[2] ?? 0) || null : null;
      continue;
    }
    if (part && HEAD_END.test(line)) {
      part = null;
      continue;
    }
    if (/https?:\/\//.test(line)) {
      // A link right under "Recipe" is fine; one after the list ends it.
      if (out.ingredients.length) part = null;
      continue;
    }
    if (part === 'ingredients') {
      if (NUMBERED_STEP.test(line) && out.ingredients.length > 1) {
        part = 'steps';
        n--;
        continue;
      }
      // "Diane Sauce", on its own above more ingredients, names a part of the dish.
      const marked = /[:\-–⬇↓]\uFE0F?$/.test(line);
      // (In a list with a blank line after every item, that can't be told apart from "Salt".)
      const next = lines[n + 1] || (spaced ? '' : lines[n + 2]);
      const alone = !lines[n - 1] && !!next && !/[,\d]/.test(line) && line.split(' ').length <= 5;
      // Two headings in a row? The second is an item, like "Spray oil" under "Chicken".
      if (marked || (alone && !headed && !/\bto taste\b/i.test(line))) {
        group = line.replace(/[\s:\-–⬇↓\uFE0F]+$/u, '');
        headed = true;
        continue;
      }
      headed = false;
      if (looksLikeIngredient(line)) {
        out.ingredients.push({ line, group });
        misses = 0;
      } else if (line.length < 60 && ++misses <= 3 && !/[.!?]$/.test(line)) {
        out.ingredients.push({ line, group }); // "Salt & pepper", "Spray oil"
      } else {
        part = null;
      }
    } else if (part === 'steps' && line.length > 12) {
      out.steps.push(line.replace(/^(?:step\s*)?\d+\s*[.):]?\s*(?=[a-z])/i, ''));
    }
  }
  return ingredientLines(out.ingredients.map((i) => i.line).join('\n')) >= 2 ? out : none;
}

/**
 * Tidies a written line without changing what it says: "1kg (2.2lb) - Chicken
 * Breast, Diced" becomes "1 kg chicken breast, diced".
 */
export function tidyIngredient(line: string): string {
  return line
    .replace(/^((?:\d+\s+)?[\d./½⅓⅔¼¾⅛]+(?:\s*[-–]\s*\d+)?\s*(?:[a-z]+\.?\s*)?)\(\s*[\d½⅓⅔¼¾⅛][^)]*\)/i, '$1 ') // the same amount again in other units
    .replace(/^([\d\s./½⅓⅔¼¾⅛–-]*\d?\s*(?:kg|g|ml|l|oz|lbs?|cups?|tbsps?|tsps?)?)\s+[-–—]\s+/i, '$1 ')
    .replace(/\s+[-–—]\s+/g, ', ')
    .replace(/(\d)(kg|g|ml|l|oz|lbs?|cups?|tbsps?|tsps?)\b/i, '$1 $2')
    .replace(/\s+/g, ' ')
    .replace(/\s,/g, ',')
    .trim()
    .toLowerCase();
}
