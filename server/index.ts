import 'dotenv/config';
import express from 'express';
import { gatherLink } from './sources';
import { extractRecipe } from './extract';
import { fetchImage, findDish, toDataUrl, type CropBox, type FetchedImage } from './photo';
import { openStore, storePhotos } from './store';
import { isLoggedIn, login, loginRequired, requireLogin } from './auth';
import type { Recipe } from '../src/types';
import { join } from 'node:path';
import { existsSync } from 'node:fs';

// Cookmark's server: saves your recipes so every device sees the same ones,
// reads YouTube links for "Paste a link" (the browser can't, and the API key
// must stay off the page), and online also serves the website itself.

const app = express();
// Big enough for a recipe with 4 photos sent as data URLs.
app.use(express.json({ limit: '20mb' }));
// Online the app sits behind Render's proxy; this makes req.ip the real address.
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 8787;
const MODEL = process.env.COOKMARK_MODEL || 'claude-sonnet-5-5';
const store = openStore();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ai: !!process.env.ANTHROPIC_API_KEY, model: MODEL });
});

// Logging in. Everything else under /api needs it.
app.get('/api/session', (req, res) => res.json({ loggedIn: isLoggedIn(req), loginRequired: loginRequired() }));
app.post('/api/login', login);
app.use('/api', requireLogin);

// Your recipes and week plan.
app.get('/api/data', async (_req, res, next) => {
  try {
    res.json(await store.load());
  } catch (e) {
    next(e);
  }
});

app.put('/api/recipes/:id', async (req, res, next) => {
  try {
    const r = req.body as Recipe;
    if (!r || r.id !== req.params.id || !Array.isArray(r.photos) || !Array.isArray(r.ingredients)) {
      res.status(400).json({ error: 'That recipe looks incomplete.' });
      return;
    }
    const saved = await storePhotos(store, r);
    await store.saveRecipe(saved);
    await store.cleanPhotos();
    res.json(saved);
  } catch (e) {
    next(e);
  }
});

app.delete('/api/recipes/:id', async (req, res, next) => {
  try {
    await store.deleteRecipe(req.params.id);
    await store.cleanPhotos();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.put('/api/week', async (req, res, next) => {
  try {
    const ids = req.body;
    if (!Array.isArray(ids) || !ids.every((x) => typeof x === 'string')) {
      res.status(400).json({ error: 'The week should be a list of recipe ids.' });
      return;
    }
    await store.saveWeek(ids);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.post('/api/setup-done', async (_req, res, next) => {
  try {
    await store.markSetUp();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.get('/api/photos/:id', async (req, res, next) => {
  try {
    const p = await store.getPhoto(req.params.id);
    if (!p) {
      res.status(404).end();
      return;
    }
    // A photo never changes once saved (edits make a new one), so browsers can keep it.
    res.set('Cache-Control', 'private, max-age=31536000, immutable').type(p.mime).send(p.bytes);
  } catch (e) {
    next(e);
  }
});

app.post('/api/import', async (req, res) => {
  const url = String(req.body?.url ?? '').trim();
  let parsed: URL;
  try {
    parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) throw new Error();
  } catch {
    res.status(400).json({ error: 'That doesn’t look like a link. Paste the full address, starting with https://' });
    return;
  }

  const info = await gatherLink(parsed.toString());
  if (!info) {
    res.status(400).json({ error: 'Only YouTube links work for now. Paste a YouTube or YouTube Shorts link.' });
    return;
  }
  const warnings = [...info.notes];
  const draft = {
    title: info.title,
    creator: info.creator,
    source: info.source,
    link: parsed.toString(),
    minutes: null as number | null,
    servings: null as number | null,
    tags: [] as string[],
    photos: [] as string[],
    photoCrop: null as CropBox | null,
    ingredients: [] as { q: string; name: string }[],
    nutrition: null as null | Record<string, number>,
    allergens: [] as string[],
    warnings
  };

  // The sharpest thumbnail that exists. It goes to the browser as a data URL
  // so the page can crop it (a canvas can't read images from other sites).
  let photo: FetchedImage | null = null;
  for (const u of info.photos) {
    photo = await fetchImage(u);
    if (photo) break;
  }
  if (photo) draft.photos = [toDataUrl(photo)];
  else warnings.push('Couldn’t get the video’s photo. Upload your own photo of the food.');

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    warnings.unshift('No ANTHROPIC_API_KEY in .env, so only the title, creator and photo were filled in. Add a key to have AI read the ingredients and nutrition.');
    res.json(draft);
    return;
  }

  // Find the dish in the photo while the recipe is being read.
  const dish = photo
    ? findDish(photo, key, MODEL).catch((e) => {
        console.error('Finding the dish in the photo failed:', e);
        return null;
      })
    : Promise.resolve(null);

  try {
    const x = await extractRecipe(info, key, MODEL);
    Object.assign(draft, {
      title: x.title || draft.title,
      minutes: x.minutes,
      servings: x.servings,
      tags: x.tags,
      ingredients: x.ingredients,
      nutrition: x.nutrition,
      allergens: x.allergens
    });
    if (x.ingredientsGuessed) warnings.push('The post didn’t list ingredients, so AI suggested a typical list for this dish. Check it against the video.');
    warnings.push('Nutrition and allergens are AI estimates. Always check labels if allergies matter.');
  } catch (e) {
    console.error('AI extraction failed:', e);
    warnings.unshift('AI couldn’t read this one, so fill in the ingredients yourself. (' + (e instanceof Error ? e.message : 'error') + ')');
  }
  draft.photoCrop = await dish;
  if (photo && !draft.photoCrop) warnings.push('This video’s thumbnail doesn’t show the dish clearly. Upload your own photo of the food.');
  res.json(draft);
});

// Unknown /api paths get a clear 404 instead of the web page.
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Errors: log the details here, send the browser a plain message.
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong saving that. Try again in a moment.' });
});

// Online (after `npm run build`), this server also serves the website itself.
const dist = join(process.cwd(), 'dist');
if (existsSync(join(dist, 'index.html'))) {
  app.use(express.static(dist, { index: false }));
  app.get('*', (_req, res) => res.sendFile(join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(
    `Cookmark server on http://localhost:${PORT} (AI ${process.env.ANTHROPIC_API_KEY ? 'on' : 'off: add ANTHROPIC_API_KEY to .env'}, ` +
      `saving to ${process.env.DATABASE_URL ? 'the database' : 'the data folder'}, login ${loginRequired() ? 'on' : 'off'})`
  );
});
