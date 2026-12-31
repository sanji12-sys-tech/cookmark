# Cookmark: notes for Claude Code

Personal recipe app: save recipes from YouTube, TikTok and recipe pages (Facebook/Instagram links are deliberately not opened: their rules forbid it; old saved recipes may still carry those sources), plan the week, export a shopping list.
The owner is learning to code; explain changes in plain language and keep commits small with clear messages.

## Commands
- `npm run dev`: Vite web app (5173) + server (8787) together; Vite proxies `/api` to the server
- `npm run build`: typecheck (`tsc -b`) + production build. Run it before committing.
- `npm test`: the checks in `tests/` (import checking, amounts, shopping list, plan, search). Run it before committing too.
- `npm start`: the server alone; it also serves `dist/` (this is what Render runs).

## Stack
- React 18 + TypeScript + Vite, plain CSS in `src/styles.css` (no CSS framework)
- Live site: Render free web service (`render.yaml`), auto-deploys on every push to `main`. Database: Neon Postgres via `DATABASE_URL`. The free service sleeps after ~15 min idle; the first visit then takes up to a minute.
- Data lives on the server (`server/store.ts`): Postgres when `DATABASE_URL` is set (tables are created on start), else JSON + photo files in `data/` (gitignored). Photos are stored apart from recipes and served at `/api/photos/<id>`; data-URL photos are converted on save. `src/lib/store.ts` talks to `/api/*`, keeps a copy in IndexedDB (`cookmark:copy`) so the site opens offline, and queues changes until they can be sent. The older `cookmark:v1` data is only kept to offer "Move my recipes online". If you change the `Recipe` shape in `src/types.ts`, migrate saved recipes when loading.
- Login: one password in `APP_PASSWORD` (`server/auth.ts`), with a signed cookie that lasts a year. No `APP_PASSWORD` means no login (local dev).
- `server/` is Express run with `tsx`. `/api/import` gathers text (`sources.ts`, `recipePage.ts`, `web.ts`), asks Claude (`extract.ts`, `@anthropic-ai/sdk`), then checks the answer (`verify.ts`). `YOUTUBE_API_KEY` is optional. Secrets (`ANTHROPIC_API_KEY`, `APP_PASSWORD`, `DATABASE_URL`) come from `.env` locally or Render's environment settings. They must never be sent to the browser or committed.

- Screens are hash routes (`src/lib/router.ts`). `public/sw.js` caches the site for offline use and never caches `/api` data (photos excepted).
- Security (`server/safety.ts`, checks in `tests/safety.test.ts`): with no `APP_PASSWORD` the server answers this computer only. Request bodies are read after login. Only http(s) links are saved or shown (`safeLink`). The page may only run this site's own code (the Content-Security-Policy), so a new outside service, inline script or `<style>` needs a change there. Links to other sites go through `openPublic`. Text from other sites is searched in one pass (`swap`, `tagsOf`), never with a "start, anything, end" pattern, which a trick page can use to freeze the server.

## Design rules (Anthropic-style)
- Colours: ivory `#FAF9F5` page, white cards, slate `#141413` text and primary buttons, clay `#D97757` as the one accent (icons, focus rings; never as text on white). Warm greys only. The one exception, at the owner's request: in the **PDF export only**, each aisle header has its own pastel band (`AISLE_COLOURS` in `lib/aisles.ts`, applied in the `@media print` styles). Keep these off the website.
- Dark mode: `:root[data-theme='dark']` in `styles.css` holds the dark value of every colour variable. `index.html` picks the theme before the page draws (a saved choice, else the device setting), and `lib/theme.ts` runs the sun/moon button. Any new colour must be a variable with both a light and a dark value. Things on photos (pills, floating buttons, placeholder tints) keep fixed colours. `@media print` resets everything to light, so the PDF never prints dark.
- Logo: the "recipe egg" (a recipe card with a turned corner that is also a fried egg), our own drawing, chosen by the owner. `components/Logo.tsx` for the header and login, `IconEgg` for one-colour use, `public/icons/egg*` for browsers and phones. If the icon files change, give them new names: `sw.js` and phones keep the old ones.
- Serif (`--serif`) for headings, sans (`--sans`) for everything else. No emoji, no gradients.
- Touch targets ≥ 44px, real `<button>`/`<a>`/`<label>`, text contrast ≥ 4.5:1.
- Max 4 photos per recipe (`MAX_PHOTOS`).

## Behaviour to keep
- Screenshots are built but switched off (`SCREENSHOTS_ON` in `src/types.ts`) at the owner's request. Before switching on, test at least 5 real Reels/Facebook screenshots; every ingredient must be right or flagged. How they work (`server/screenshots.ts`): the AI only copies out the words, twice and separately. The first reading becomes a source of kind `screenshot` and goes through the same quote check. `disagreements` lists what the two readings differ on, because the quote check alone can't catch a misread "1/2". Viewers' comments are cut out by code. Screenshots are never saved. Keep both readings.
- When anything about the ingredients is unclear (spoken only, no amount, hard to read, left out, from a viewer), `server/doubts.ts` says so and the import screen shows a "Double-check the ingredients against the video" box with a link. The owner asked for this. Clear recipes show no box, so it keeps its meaning. Foods keep the creator's own words (`ownWords`); only true Australian synonyms are swapped.
- What counts as the creator's words on TikTok: the caption, the words typed on the video (`stickersOnItem`, source kind `onscreen`; some creators list the whole recipe only there) and the subtitles. `server/foods.ts` holds two word lists: `TAGALOG` lets "bawang" prove "garlic", and `FOODS` spots foods the creator mentions that aren't in the list. Neither ever adds an ingredient; the second only adds a line to the double-check box. Put only true translations in `TAGALOG`.
- YouTube gives an empty file for captions. Don't work around that: `unheard` in `server/sources.ts` tells the owner how to paste the transcript when the written recipe is thin.
- TikTok links are read from the public page's own data (`readTikTok` in `server/sources.ts`), one at a time, when the owner asks. The owner chose this knowing TikTok's terms discourage it. If TikTok blocks it, don't work around the block (no fake browser names, proxies or logins): say so, and take the feature out if it stays broken.
- **Never invent ingredients.** This is the owner's top rule. Each imported ingredient needs an exact quote from a source, and `server/verify.ts` drops any that don't match and says so. Nothing found means an empty list. Don't loosen this, and don't let the AI "fill gaps". A blocked site isn't bypassed: name it and let the owner paste the text.
- Recipes imported before this check have no `sources` and show a "Check the source" prompt. Never change them without the owner pressing Save.
- Minutes or servings of 0 mean "not given". Show that, don't make up a number.
- Shopping list items show every amount and which recipe it's for (`lib/shopping.ts`), grouped by supermarket aisle (`lib/aisles.ts`). Names are cleaned before merging (`lib/ingredients.ts`: notes move next to the amount, plurals and spellings match, salt-and-pepper splits in two, water is left off). Saved recipes are never rewritten.
- The owner shops with the This week list on their iPhone. Ticks are kept in `localStorage` (`lib/ticks.ts`) until "Clear ticks". The search box matches ingredient names only. The bottom summary bar appears once half the items are ticked.
- "Send to Apple Notes" shares `Grocery list.md` (`notesMarkdown` in `lib/shopping.ts`) through the share sheet, which needs https. The note is laid out like the PDF: `# Grocery list for this week`, the summary, `## Meals`, `## Shopping list`, bold aisle names, and `- [ ]` items. The file type is plain `text/plain` so iPhone Safari will share it; where sharing fails, the file is downloaded instead. The owner uses an iPhone (iOS 26) only, no Mac, and chose Markdown.
- "High protein" = nutrition.protein ≥ 30 g per serving, worked out from the numbers, not stored as a tag.
- Unfinished recipes (`lib/unfinished.ts`): what was read from a link and unsaved form changes stay in `localStorage` for two days, until Save or Cancel, because iPhone Safari reloads the page when the owner leaves to check the video. A link keeps being read if you go to another screen.
- Foods that were spotted but not listed (`suggest`) are offered as buttons under the ingredients box. Only the owner's tap adds them. The same goes for foods seen in the cover photo (`seen`, from `lookAtPhoto` in `server/photo.ts`): a guess, sometimes wrong, so it's labelled as one, never added by itself, and only offered when the creator left foods unnamed or gave no amounts.
- Many TikToks only show some foods and never write them ("fresh veggies"). Nothing in the page names them, so the site says so (`general`) instead of guessing.
- The site was reviewed against github.com/vercel-labs/web-interface-guidelines and addyosmani/web-quality-skills (December 2026). `components/Crash.tsx` shows a message instead of a blank page if a screen breaks.
- AI-imported recipes always go through the editable form before saving; show the server's `warnings`.
