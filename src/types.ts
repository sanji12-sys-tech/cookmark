export type Source = 'YouTube' | 'Facebook' | 'Instagram' | 'Web';

export type Tag = 'filipino' | 'beef' | 'rice' | 'mealprep';

export const TAG_LABELS: Record<Tag, string> = {
  filipino: 'Filipino',
  beef: 'Beef',
  rice: 'Best with rice',
  mealprep: 'Meal prep'
};

export const ALL_TAGS: Tag[] = ['filipino', 'beef', 'rice', 'mealprep'];

export interface Ingredient {
  /** Amount, e.g. "500 g" or "3 cloves". Empty when unknown. */
  q: string;
  name: string;
}

/** Per serving, estimated. */
export interface Nutrition {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  sat: number;
  fibre: number;
  sugar: number;
  /** milligrams */
  sodium: number;
}

export interface Recipe {
  id: string;
  title: string;
  /** Who made it: the YouTube channel, Facebook page or Instagram account. */
  creator: string;
  source: Source;
  link: string;
  minutes: number;
  servings: number;
  tags: Tag[];
  /** Up to 4. Remote URLs or data URLs from uploads. */
  photos: string[];
  ingredients: Ingredient[];
  nutrition: Nutrition | null;
  allergens: string[];
  createdAt: number;
  sample?: boolean;
}

/** What the import server sends back: a draft the user can check before saving. */
export interface ImportDraft {
  title: string;
  creator: string;
  source: Source;
  link: string;
  minutes: number | null;
  servings: number | null;
  tags: Tag[];
  photos: string[];
  /** Where the finished dish is in photos[0], as fractions 0 to 1. Null if AI saw no food. */
  photoCrop?: CropBox | null;
  ingredients: Ingredient[];
  nutrition: Nutrition | null;
  allergens: string[];
  /** Notes for the user, e.g. "No API key set, so ingredients weren't read." */
  warnings: string[];
}

export const MAX_PHOTOS = 4;

/** A box in a photo: left, top, width and height as fractions of the image. */
export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
