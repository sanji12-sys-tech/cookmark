# Cookmark

Save the recipes you find on YouTube, plan the week, and take one shopping list to the shops.

- **Paste a link**: Cookmark reads the video's description, the recipe page the creator links to, the comments and any captions it can open. Every ingredient has to match words found there, or it's left out and you're told. You check the result before saving.
- **Recipes**: photo cards (up to 4 photos each), search by dish or ingredients, filters, sorting and favourites.
- **Recipe page**: ingredients that scale with the servings, the method, your own notes, estimated nutrition per serving and allergens.
- **Cook mode**: one step at a time in big text, with that step's ingredients and timers. The screen stays on where the phone allows it.
- **This week**: put meals on days, or let Cookmark spread them out.
- **Shopping**: one combined list by supermarket aisle, with totals and what each ingredient is for. Add your own items, export it as a PDF, or send it to Apple Notes with tick boxes.
- **Works without a connection**: it opens from a copy on your device, and changes are sent when you're back online. Reading a new link needs a connection.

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

First put a password after `APP_PASSWORD=` in `.env`. Without one, Cookmark only answers this computer, so nobody else on your Wi-Fi can open your recipes. Then run `npm run dev:phone` and on your iPhone (same Wi-Fi) open **https://&lt;your PC's Wi-Fi IP&gt;:5173**. The terminal prints the address next to "Network". The first time, Safari warns that the certificate isn't trusted: tap **Show Details → visit this website**. It's your own PC's self-signed certificate, and https is what lets the iPhone share the shopping list file to Mail.

### Put it on your iPhone home screen

Open the online site in Safari, tap **Share → Add to Home Screen**. The home screen app has its own login and its own shopping ticks, separate from Safari.

A link ending in `?add=` plus a recipe's address opens the import with it filled in, which is handy for an iPhone shortcut.

### Turn on the AI import

1. Create an API key at [platform.claude.com/keys/api-keys](https://platform.claude.com/keys/api-keys). For **Expires**, pick "Never" or a date far away; for **Scope**, pick your workspace, not "Organization". It needs a little prepaid credit; one import costs a few cents or less.
2. Open `.env` and paste it after `ANTHROPIC_API_KEY=`.
3. Restart `npm run dev`.

Without a key, "Paste a link" still copies ingredients that are clearly listed, but it doesn't estimate nutrition or allergens. `.env` is in `.gitignore`, so your key never goes to GitHub.

## What the import reads

YouTube videos and Shorts, TikTok videos, and recipe web pages. Facebook and Instagram tell outside apps to stay out, so Cookmark doesn't open their links: copy the caption and paste it as text.

For a YouTube video it looks at the description, the creator's recipe link, the comments (the creator's own first) and the captions. Some places can't be read by apps: YouTube usually keeps captions back, and some recipe sites block outside readers. Cookmark names the page it couldn't open, and you can copy the recipe from there and paste it in.

For a TikTok it looks at the caption, the creator's recipe link and the subtitles. TikTok has no official way for apps to read captions and its terms say not to collect data from the site, so this reads one video at a time, only when you ask, and it may stop working.

**Built but switched off** (`SCREENSHOTS_ON` in `src/types.ts`), until it's been tried on real posts: screenshots work for any app, and for cookbooks. They need the AI key. Cookmark reads them twice, separately, and points out any ingredient the two readings don't agree on, so you can compare it with the picture. What viewers wrote in the comments isn't used. The screenshots go to Anthropic's AI to be read and aren't saved in Cookmark.

If the ingredients aren't written anywhere it can read, the list stays empty. It never guesses.

Optional: a free YouTube Data API key in `YOUTUBE_API_KEY` makes reading descriptions and comments more dependable, mostly for the online site.

Nutrition and allergens are AI estimates, so always check labels when allergies matter.

## Project layout

```
src/
  App.tsx                 puts the screens together
  components/             one file per screen or part: Library, RecipePage, CookMode, ImportPage, WeekView, ShopView...
  lib/store.ts            loading, saving, and the copy kept on your device
  lib/router.ts           which screen is showing
  lib/plan.ts             the week plan
  lib/shopping.ts         combined shopping list + Apple Notes text
  lib/quantity.ts         scaling amounts and adding them up
  lib/cook.ts, cooking.ts finding timers in steps, and running them
  lib/aisles.ts           which supermarket aisle each ingredient is in
  lib/recipe.ts           formatting, tags, nutrition tiles
  data/seed.ts            sample recipes for first run
  styles.css              the look: ivory, slate, clay, serif headings
server/
  index.ts                the API (recipes, photos, login, import) + serves the site
  store.ts                saving to the database (online) or data/ (laptop)
  auth.ts                 the password login
  sources.ts              gathers the text: description, comments, captions, linked page
  recipePage.ts           finds the recipe in a web page or in plain text
  web.ts                  opens web pages safely
  extract.ts              asks Claude to pick out the recipe, with a quote for each ingredient
  verify.ts               checks each quote against the text, and drops what doesn't match
public/
  sw.js                   lets the site open without a connection
tests/                    run with npm test
```

Run `npm test` and `npm run build` before saving changes to Git.
