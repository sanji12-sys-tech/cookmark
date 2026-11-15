# Cookmark

Save the recipes you find on YouTube, Facebook and Instagram, plan the week, and take one shopping list to the shops.

- **Recipes**: photo cards (up to 4 photos each), search, and filters for 30 min or less, High protein, Filipino, Best with rice, Beef and Meal prep.
- **Recipe page**: photos, ingredients, the video link, estimated nutrition per serving (calories, protein, carbs, fat, saturated fat, fibre, sugar, sodium) and allergens.
- **This week**: your meals plus a combined shopping list that shows what each ingredient is for. Export it as a PDF, or send it to Apple Notes as a checklist.
- **Paste a link**: AI reads a YouTube, Facebook or Instagram link and fills in the name, creator, time, servings, photos, ingredients, nutrition and allergens. You check the result before saving.

Your recipes are saved in your browser (IndexedDB), so they stay put between visits on the same browser.

## Run it on your PC (Windows)

You need **Node.js 20 or newer** ([nodejs.org](https://nodejs.org), LTS version) and Git.

In Cursor, open a terminal (**Terminal → New Terminal**) in the project folder:

```bash
npm install
copy .env.example .env      # on Mac/Linux: cp .env.example .env
npm run dev
```

Then open **http://localhost:5173**.

`npm run dev` starts two things together: the website (port 5173) and the small import server that reads links (port 8787).

### Turn on the AI import

1. Get an API key at [console.anthropic.com](https://console.anthropic.com) (it needs a little prepaid credit; one import costs a few cents or less).
2. Open `.env` and paste it after `ANTHROPIC_API_KEY=`.
3. Restart `npm run dev`.

Without a key, "Paste a link" still fills in the title, creator and photos, and you type the rest. `.env` is in `.gitignore`, so your key never goes to GitHub.

## What each platform gives the import

| Platform | Title & creator | Photos | Ingredients |
|---|---|---|---|
| YouTube | Yes (official oEmbed) | 4 (cover + 3 video frames) | From the description; AI fills gaps |
| Facebook | Usually | 1 cover photo | From the caption if Facebook shares it |
| Instagram | Usually | 1 cover photo | From the caption if Instagram shares it |

Facebook and Instagram sometimes block outside readers. When they do, the app tells you and you fill in the rest yourself. Nutrition and allergens are AI estimates, so always check labels when allergies matter.

## Project layout

```
src/
  App.tsx                 screens + state wiring
  components/             Library, RecipeCard, RecipeDetail, WeekView, NotesModal, AddRecipe, RecipeForm
  lib/store.ts            saving to the browser (IndexedDB)
  lib/shopping.ts         combined shopping list + Apple Notes text
  lib/recipe.ts           formatting, tags, nutrition tiles
  data/seed.ts            sample recipes for first run
  styles.css              the look: ivory, slate, clay, serif headings
server/
  index.ts                /api/import endpoint
  sources.ts              reads YouTube / Facebook / Instagram pages
  extract.ts              asks Claude to turn the page into a recipe
```

## Ideas for next

- Assign meals to days (Mon–Sun)
- Sync between phone and PC (e.g. Supabase or Firebase), so the list is on your phone without exporting
- Install it on your iPhone home screen (PWA)
- Group the shopping list by supermarket aisle
