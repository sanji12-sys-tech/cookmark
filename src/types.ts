export type Source = 'YouTube' | 'Facebook' | 'Instagram' | 'TikTok' | 'Web';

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
  /** The part of the dish it's for, e.g. "Diane sauce". */
  group?: string;
}

/** One step of the method. */
export interface Step {
  text: string;
  /** When it happens in the video, in seconds, if the creator listed times. */
  at?: number;
}

/** Where a recipe's ingredients were read from. */
export type SourceKind = 'pasted' | 'screenshot' | 'page' | 'description' | 'onscreen' | 'creator-comment' | 'captions' | 'viewer-comment';

export interface RecipeSource {
  kind: SourceKind;
  /** e.g. "chefjackovens.com" or "Video description" */
  label: string;
  url?: string;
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
  /** Who made it: the YouTube channel, Facebook page, Instagram or TikTok account. */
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
  /** Added later, so older saved recipes may not have these. */
  steps?: Step[];
  /** What the ingredients were copied from. Missing on recipes imported before sources were checked. */
  sources?: RecipeSource[];
  /** Your own notes, e.g. "less sugar next time". */
  notes?: string;
  favourite?: boolean;
  timesCooked?: number;
  lastCooked?: number;
}

/** One meal in the week plan. */
export interface PlanEntry {
  /** Recipe id. */
  id: string;
  /** 0 is Monday, 6 is Sunday; null means any day. */
  day: number | null;
  /** How many servings you're making; null means as the recipe is written. */
  servings: number | null;
}

/** Something you added to the shopping list yourself. */
export interface ExtraItem {
  id: string;
  name: string;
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
  /** Each with the exact words it was copied from. */
  ingredients: (Ingredient & { from: SourceKind; quote: string })[];
  steps: Step[];
  nutrition: Nutrition | null;
  allergens: string[];
  /** Everything that was read, and which of them the ingredients came from. */
  sources: (RecipeSource & { used: boolean })[];
  /** Places that probably have the recipe but don't let Cookmark in. */
  blocked: { label: string; url: string }[];
  /** What isn't certain about the ingredients, for the user to compare with the video. Empty when all is clear. */
  check: string[];
  /** Foods or lines from the source that aren't among the ingredients, offered as one-tap additions. */
  suggest?: string[];
  /** Foods seen in the cover photo that the creator didn't write down. A guess, offered the same way. */
  seen?: string[];
  /** Other notes for the user. */
  warnings: string[];
}

export const MAX_PHOTOS = 4;
export const MAX_SCREENSHOTS = 6;
/** Reading screenshots is built but switched off until it's been tried on real Reels and Facebook posts. */
export const SCREENSHOTS_ON: boolean = false;

/** A box in a photo: left, top, width and height as fractions of the image. */
export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
