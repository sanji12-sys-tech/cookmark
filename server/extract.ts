import Anthropic from '@anthropic-ai/sdk';
import type { LinkInfo } from './sources';

// Asks Claude to turn what we found on the page into a structured recipe.

const TAGS = ['filipino', 'beef', 'rice', 'mealprep'] as const;

export interface Extracted {
  title: string;
  minutes: number | null;
  servings: number | null;
  tags: string[];
  ingredients: { q: string; name: string }[];
  nutrition: {
    kcal: number; protein: number; carbs: number; fat: number;
    sat: number; fibre: number; sugar: number; sodium: number;
  } | null;
  allergens: string[];
  ingredientsGuessed: boolean;
}

const SYSTEM = `You turn cooking videos and posts into structured recipes for a home cook in Australia.
You get the video's title, creator and description or caption. Reply with ONE JSON object only, no prose, matching:
{
  "title": string,                 // short dish name, no emojis or channel name
  "minutes": number | null,        // total time incl. cooking; estimate if not stated
  "servings": number | null,       // estimate if not stated
  "tags": string[],                // any of: "filipino" (Filipino dish), "beef" (main protein is beef), "rice" (best served with rice), "mealprep" (keeps well for several days)
  "ingredients": [{"q": string, "name": string}],  // q = amount like "500 g" or "2 tbsp" ("" if unknown); name in lower case; Australian names (capsicum, coriander, spring onion, thickened cream)
  "ingredientsGuessed": boolean,   // true if the text had no ingredient list and you inferred a typical one from the dish
  "nutrition": {"kcal": n, "protein": n, "carbs": n, "fat": n, "sat": n, "fibre": n, "sugar": n, "sodium": n} | null,  // PER SERVING estimate from the ingredients; grams, sodium in mg; whole numbers
  "allergens": string[]            // from: Gluten, Wheat (gluten), Egg, Dairy, Soy, Peanut, Tree nuts, Sesame, Fish, Shellfish, Mustard, Sulphites, Lupin, Celery
}
If the text lists ingredients, use exactly those. If it doesn't, infer a typical ingredient list for the dish and set ingredientsGuessed to true.`;

function clampNum(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export async function extractRecipe(info: LinkInfo, apiKey: string, model: string): Promise<Extracted> {
  const client = new Anthropic({ apiKey });
  const user = [
    `Platform: ${info.source}`,
    `Link: ${info.url}`,
    `Title: ${info.title || '(unknown)'}`,
    `Creator: ${info.creator || '(unknown)'}`,
    '',
    'Description / caption:',
    info.text ? info.text.slice(0, 12000) : '(none available)'
  ].join('\n');

  const msg = await client.messages.create({
    model,
    // The model thinks before answering; leave room for that plus the JSON.
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: 'user', content: user }]
  });

  const raw = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
  const p = JSON.parse(json);

  const n = p.nutrition;
  const nutrition =
    n && typeof n === 'object'
      ? {
          kcal: clampNum(n.kcal) ?? 0,
          protein: clampNum(n.protein) ?? 0,
          carbs: clampNum(n.carbs) ?? 0,
          fat: clampNum(n.fat) ?? 0,
          sat: clampNum(n.sat) ?? 0,
          fibre: clampNum(n.fibre) ?? 0,
          sugar: clampNum(n.sugar) ?? 0,
          sodium: clampNum(n.sodium) ?? 0
        }
      : null;

  return {
    title: String(p.title || info.title || '').slice(0, 120),
    minutes: clampNum(p.minutes),
    servings: clampNum(p.servings),
    tags: Array.isArray(p.tags) ? p.tags.filter((t: unknown) => TAGS.includes(t as (typeof TAGS)[number])) : [],
    ingredients: Array.isArray(p.ingredients)
      ? p.ingredients
          .map((i: { q?: unknown; name?: unknown }) => ({ q: String(i?.q ?? '').trim(), name: String(i?.name ?? '').trim() }))
          .filter((i: { name: string }) => i.name)
          .slice(0, 60)
      : [],
    nutrition,
    allergens: Array.isArray(p.allergens) ? p.allergens.map(String).slice(0, 14) : [],
    ingredientsGuessed: !!p.ingredientsGuessed
  };
}
