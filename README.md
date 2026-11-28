# Cookmark

Save the recipes you find on YouTube, plan the week, and take one shopping list to the shops.

- **Recipes**: photo cards (up to 4 photos each), search, and filters for 30 min or less, High protein, Filipino, Best with rice, Beef and Meal prep.
- **Recipe page**: photos, ingredients, the video link, estimated nutrition per serving (calories, protein, carbs, fat, saturated fat, fibre, sugar, sodium) and allergens.
- **This week**: your meals plus a combined shopping list, grouped by supermarket aisle, that shows what each ingredient is for. Export it as a PDF, or send it to Apple Notes as a Markdown note with tick boxes.
- **Paste a link**: AI reads a YouTube link and fills in the name, creator, time, servings, photos, ingredients, nutrition and allergens. You check the result before saving.

Your recipes are saved on Cookmark's server, so your laptop and phone see the same ones. Online, the site is password-protected and saves to a database. On your laptop (`npm run dev`), it saves to the `data/` folder.

## Put it online (free)

Cookmark runs on [Render](https://render.com) (the website and server) with a [Neon](https://neon.com) database (your recipes and photos). Both have free plans, and you can sign in to both with GitHub.

1. **Neon:** create a project, then copy its **connection string** (starts with `postgresql://`).
2. **Render:** choose **New → Blueprint**, pick this GitHub repo, and fill in:
   - `APP_PASSWORD`: the password you'll log in with
   - `ANTHROPIC_API_KEY`: your key from `.env`
   - `DATABASE_URL`: the Neon connection string
3. Wait for the deploy to finish, open the `onrender.com` address it shows, and log in.
4. On your laptop's browser, click **Move my recipes online** to bring over the recipes saved there before.

Every `git push` to `main` updates the site automatically. On the free plan the site sleeps after 15 minutes without visits, so the first visit after that takes up to a minute.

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

### Open it on your iPhone

Run `npm run dev:phone` instead, then on your iPhone (same Wi-Fi) open **https://&lt;your PC's Wi-Fi IP&gt;:5173**. The terminal prints the address next to "Network". The first time, Safari warns that the certificate isn't trusted: tap **Show Details → visit this website**. It's your own PC's self-signed certificate, and https is what lets the iPhone share the shopping list file to Mail.

### Turn on the AI import

1. Get an API key at [console.anthropic.com](https://console.anthropic.com) (it needs a little prepaid credit; one import costs a few cents or less).
2. Open `.env` and paste it after `ANTHROPIC_API_KEY=`.
3. Restart `npm run dev`.

Without a key, "Paste a link" still fills in the title, creator and photos, and you type the rest. `.env` is in `.gitignore`, so your key never goes to GitHub.

## What the import reads

Only YouTube links (videos and Shorts) are supported for now. Facebook and Instagram block outside readers too often to be useful.

| Platform | Title & creator | Photos | Ingredients |
|---|---|---|---|
| YouTube | Yes (official oEmbed) | 1 sharp cover, cropped by AI to the finished dish | From the description; AI fills gaps |

Nutrition and allergens are AI estimates, so always check labels when allergies matter.

## Project layout

```
src/
  App.tsx                 screens + state wiring
  components/             Library, RecipeCard, RecipeDetail, WeekView, NotesModal, AddRecipe, RecipeForm
  lib/store.ts            loading and saving through the server
  lib/shopping.ts         combined shopping list + Apple Notes text
  lib/aisles.ts           which supermarket aisle each ingredient is in
  lib/recipe.ts           formatting, tags, nutrition tiles
  data/seed.ts            sample recipes for first run
  styles.css              the look: ivory, slate, clay, serif headings
server/
  index.ts                the API (recipes, photos, login, import) + serves the site
  store.ts                saving to the database (online) or data/ (laptop)
  auth.ts                 the password login
  sources.ts              reads YouTube pages
  extract.ts              asks Claude to turn the page into a recipe
```

## Ideas for next

- Assign meals to days (Mon–Sun)
- Install it on your iPhone home screen (PWA)