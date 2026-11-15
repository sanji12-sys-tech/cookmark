import type { Recipe, Nutrition, Tag, Source } from '../types';

// Sample recipes so the app isn't empty on first run. Nutrition is a rough
// estimate. Delete them from each recipe's page once you've added your own.

const yt = (q: string) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q + ' recipe');
const fb = (q: string) => 'https://www.facebook.com/search/videos/?q=' + encodeURIComponent(q);
const ig = (q: string) => 'https://www.instagram.com/explore/search/keyword/?q=' + encodeURIComponent(q);

function n(kcal: number, protein: number, carbs: number, fat: number, sat: number, fibre: number, sugar: number, sodium: number): Nutrition {
  return { kcal, protein, carbs, fat, sat, fibre, sugar, sodium };
}

function mk(
  id: string,
  title: string,
  source: Source,
  minutes: number,
  servings: number,
  tags: Tag[],
  nutrition: Nutrition,
  allergens: string[],
  ing: [string, string][]
): Recipe {
  const link = source === 'Facebook' ? fb(title) : source === 'Instagram' ? ig(title) : yt(title);
  return {
    id,
    title,
    creator: 'Sample recipe',
    source,
    link,
    minutes,
    servings,
    tags,
    photos: [],
    ingredients: ing.map(([q, name]) => ({ q, name })),
    nutrition,
    allergens,
    createdAt: 0,
    sample: true
  };
}

export const SEED_RECIPES: Recipe[] = [
  mk('adobo', 'Chicken Adobo', 'YouTube', 45, 4, ['filipino', 'rice', 'mealprep'], n(520, 38, 12, 34, 10, 1, 6, 1800), ['Soy', 'Wheat (gluten)'],
    [['1 kg', 'chicken thighs'], ['1/2 cup', 'soy sauce'], ['1/3 cup', 'white vinegar'], ['1 head', 'garlic'], ['3', 'bay leaves'], ['1 tsp', 'black peppercorns'], ['1 tbsp', 'brown sugar']]),
  mk('tapa', 'Beef Tapa with Garlic Rice', 'Facebook', 40, 4, ['filipino', 'beef', 'rice'], n(650, 40, 55, 28, 9, 1, 10, 1500), ['Soy', 'Wheat (gluten)', 'Egg'],
    [['500 g', 'beef sirloin, thinly sliced'], ['1/4 cup', 'soy sauce'], ['2 tbsp', 'calamansi or lemon juice'], ['1 head', 'garlic'], ['2 tbsp', 'brown sugar'], ['4', 'eggs'], ['3 cups', 'cooked rice']]),
  mk('salmon', 'Garlic Butter Salmon', 'Instagram', 20, 2, ['rice'], n(480, 36, 3, 36, 14, 0.5, 1, 420), ['Fish', 'Dairy'],
    [['2', 'salmon fillets'], ['3 tbsp', 'butter'], ['4 cloves', 'garlic'], ['1', 'lemon'], ['1 handful', 'parsley']]),
  mk('caldereta', 'Beef Caldereta', 'YouTube', 90, 6, ['filipino', 'beef', 'rice', 'mealprep'], n(590, 42, 24, 36, 12, 4, 9, 1100), ['Dairy'],
    [['1 kg', 'beef chuck'], ['400 g', 'tomato sauce'], ['2', 'potatoes'], ['1', 'carrot'], ['1', 'red capsicum'], ['1/2 cup', 'green olives'], ['1/2 cup', 'grated cheese'], ['4 cloves', 'garlic']]),
  mk('friedrice', 'Beef Mince Fried Rice', 'Facebook', 25, 4, ['beef', 'mealprep'], n(610, 32, 68, 22, 7, 4, 4, 1350), ['Egg', 'Soy', 'Wheat (gluten)'],
    [['3 cups', 'cooked rice (day-old)'], ['500 g', 'beef mince'], ['2', 'eggs'], ['1 cup', 'frozen peas & carrots'], ['3 tbsp', 'soy sauce'], ['2', 'spring onions'], ['3 cloves', 'garlic']]),
  mk('tuscan', 'One-Pot Creamy Tuscan Pasta', 'YouTube', 30, 4, [], n(780, 42, 72, 34, 18, 5, 6, 780), ['Wheat (gluten)', 'Dairy'],
    [['400 g', 'penne'], ['2', 'chicken breasts'], ['1/2 cup', 'sun-dried tomatoes'], ['2 cups', 'baby spinach'], ['3 cloves', 'garlic'], ['300 ml', 'thickened cream'], ['1/2 cup', 'parmesan']]),
  mk('wings', 'Air-Fryer Honey Soy Wings', 'Instagram', 35, 4, ['rice', 'mealprep'], n(540, 40, 22, 32, 9, 0, 19, 1150), ['Soy', 'Wheat (gluten)', 'Sesame'],
    [['1 kg', 'chicken wings'], ['3 tbsp', 'honey'], ['3 tbsp', 'soy sauce'], ['3 cloves', 'garlic'], ['1 tsp', 'sesame seeds']]),
  mk('teriyaki', 'Teriyaki Chicken Rice Bowls', 'YouTube', 30, 4, ['rice', 'mealprep'], n(590, 38, 70, 15, 4, 4, 14, 1400), ['Soy', 'Wheat (gluten)', 'Sesame'],
    [['600 g', 'chicken thighs'], ['1/3 cup', 'teriyaki sauce'], ['2 cups', 'rice'], ['1 head', 'broccoli'], ['1', 'carrot'], ['1 tsp', 'sesame seeds']]),
  mk('noodles', '15-Minute Garlic Chilli Noodles', 'Facebook', 15, 2, [], n(450, 13, 66, 15, 2, 3, 5, 1250), ['Wheat (gluten)', 'Egg', 'Soy'],
    [['200 g', 'egg noodles'], ['4 cloves', 'garlic'], ['1 tbsp', 'chilli oil'], ['2 tbsp', 'soy sauce'], ['1 tsp', 'sugar'], ['2', 'spring onions']]),
  mk('sheetpan', 'Sheet-Pan Sausages & Veg', 'YouTube', 35, 4, ['mealprep'], n(620, 24, 38, 40, 13, 6, 7, 1100), ['Wheat (may be in sausages)'],
    [['6', 'pork sausages'], ['500 g', 'baby potatoes'], ['1', 'red capsicum'], ['1', 'red onion'], ['1 head', 'broccoli'], ['2 tbsp', 'olive oil']])
];

export const SEED_WEEK = ['adobo', 'salmon', 'tapa'];
