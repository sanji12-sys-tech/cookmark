import 'dotenv/config';
import express from 'express';
import { gatherLink, sourceOf } from './sources';
import { parseScreenshots, readScreenshots, type Reading } from './screenshots';
import { doubts } from './doubts';
import Anthropic from '@anthropic-ai/sdk';
import { extractRecipe, readWithoutAi } from './extract';
import { fetchImage, lookAtPhoto, notListed, toDataUrl, type FetchedImage } from './photo';
import { openStore, storePhotos } from './store';
import { isLoggedIn, login, loginRequired, requireLogin } from './auth';
import type { ImportDraft, PlanEntry, Recipe } from '../src/types';
import { MAX_SCREENSHOTS, SCREENSHOTS_ON } from '../src/types';
import { parseIngredientLine } from '../src/lib/recipe';
import { headers, limit, pageRules, safeRecipe, thisComputerOnly } from './safety';
import { join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

// Cookmark's server: saves your recipes so every device sees the same ones,
// reads video and recipe links for "Paste a link" (the browser can't, and the API key
// must stay off the page), and online also serves the website itself.

const app = express();
app.disable('x-powered-by');
// Online the app sits behind Render's proxy; this makes req.ip the real address.
app.set('trust proxy', 1);

const dist = join(process.cwd(), 'dist');
const built = existsSync(join(dist, 'index.html'));
app.use(headers(pageRules(built ? readFileSync(join(dist, 'index.html'), 'utf8') : '')));
if (!loginRequired()) app.use(thisComputerOnly);

const PORT = Number(process.env.PORT) || 8787;
const MODEL = process.env.COOKMARK_MODEL || 'claude-sonnet-5-5';
const store = openStore();

// Saving a recipe stores its photos, then clears out unused ones. Two at once
// could delete each other's new photos, so they take turns.
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = turn.then(work);
  turn = mine.catch(() => {});
  return mine;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ai: !!process.env.ANTHROPIC_API_KEY, model: MODEL });
});

// Logging in. Everything else under /api needs it.
app.get('/api/session', (req, res) => res.json({ loggedIn: isLoggedIn(req), loginRequired: loginRequired() }));
app.post('/api/login', express.json({ limit: '2kb' }), login);
app.use('/api', requireLogin);
// Only read once you're logged in. Big enough for a recipe with 4 photos sent as data URLs.
app.use('/api', express.json({ limit: '20mb' }));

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
    const saved = await inTurn(async () => {
      const s = await storePhotos(store, safeRecipe(r));
      await store.saveRecipe(s);
      await store.cleanPhotos();
      return s;
    });
    res.json(saved);
  } catch (e) {
    next(e);
  }
});

app.delete('/api/recipes/:id', async (req, res, next) => {
  try {
    await inTurn(async () => {
      await store.deleteRecipe(req.params.id);
      await store.cleanPhotos();
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.put('/api/week', async (req, res, next) => {
  try {
    // A list of meals. Plain recipe ids (what older copies of the app send) work too.
    const plan: PlanEntry[] | null = Array.isArray(req.body)
      ? req.body.map((x) => (typeof x === 'string' ? { id: x, day: null, servings: null } : { id: x?.id, day: x?.day ?? null, servings: x?.servings ?? null }))
      : null;
    const ok = plan?.every(
      (p) => typeof p.id === 'string' && (p.day === null || (Number.isInteger(p.day) && p.day >= 0 && p.day <= 6)) && (p.servings === null || (Number.isInteger(p.servings) && p.servings >= 1 && p.servings <= 99))
    );
    if (!plan || !ok) {
      res.status(400).json({ error: 'That week plan looks incomplete.' });
      return;
    }
    await store.savePlan(plan);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.put('/api/extras', async (req, res, next) => {
  try {
    const items = req.body;
    if (!Array.isArray(items) || items.length > 300 || !items.every((x) => typeof x?.id === 'string' && typeof x?.name === 'string')) {
      res.status(400).json({ error: 'That shopping item looks incomplete.' });
      return;
    }
    await store.saveExtras(items.map((x) => ({ id: x.id, name: x.name.slice(0, 120) })));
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

/** A plain-language reason the AI didn't answer, and what to do about it. */
function aiProblem(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'The AI key isn’t accepted any more. Make a new one at platform.claude.com/keys/api-keys and put it in ANTHROPIC_API_KEY.';
  if (e instanceof Anthropic.RateLimitError) return 'The AI is busy right now. Try again in a minute.';
  if (e instanceof Anthropic.APIError && /credit balance/i.test(e.message)) return 'Your Anthropic account is out of credit. Top it up at platform.claude.com.';
  return 'The AI couldn’t read this one.';
}

// Each import can cost a little AI credit, so there's a limit in case anyone else ever gets in.
const imports = limit(40, 60);

// Reads a recipe from a link, text you paste, screenshots, or any mix of them.
app.post('/api/import', async (req, res, next) => {
  try {
    if (imports.full('all')) {
      res.status(429).json({ error: 'That’s 40 imports in an hour, the most Cookmark allows. Try again a bit later.' });
      return;
    }
    imports.add('all');
    const url = String(req.body?.url ?? '').trim();
    const pasted = String(req.body?.text ?? '').trim();
    const images = parseScreenshots(SCREENSHOTS_ON ? req.body?.images : undefined);
    if (!images) {
      res.status(400).json({ error: `Cookmark couldn’t use those screenshots. Add up to ${MAX_SCREENSHOTS} normal pictures and try again.` });
      return;
    }
    if (url ? !/^https?:$/.test(URL.canParse(url) ? new URL(url).protocol : '') : !pasted && !images.length) {
      res.status(400).json({ error: 'That doesn’t look like a link. Paste the full address, starting with https://' });
      return;
    }
    const key = process.env.ANTHROPIC_API_KEY;
    if (images.length && !key) {
      res.status(400).json({ error: 'Reading screenshots needs an AI key, and none is set up. Paste the recipe’s text instead.' });
      return;
    }
    let shots: Reading | null = null;
    if (images.length && key) {
      try {
        shots = await readScreenshots(images, key, MODEL);
      } catch (e) {
        console.error('Reading screenshots failed:', e);
        res.status(502).json({ error: `The screenshots weren’t read. ${aiProblem(e)}` });
        return;
      }
    }
    const info = await gatherLink(url, { pasted, screenshots: shots?.text });
    if (!info) {
      res.status(400).json(
        shots
          ? { error: 'Cookmark found no recipe text in those screenshots. Make sure the ingredients are showing, and try again.' }
          : { error: `${sourceOf(url)} doesn’t let apps read its posts. ${SCREENSHOTS_ON ? 'Open the post, take a screenshot of the full caption, and add it here.' : 'Open the post, copy the caption, and paste it as text here. The link is saved with the recipe.'}` }
      );
      return;
    }
    if (shots && !shots.text) info.notes.push('No recipe text was found in the screenshots.');

    const draft: ImportDraft = {
      title: info.title,
      creator: info.creator,
      source: info.source,
      link: info.url,
      minutes: null,
      servings: null,
      tags: [],
      photos: [],
      photoCrop: null,
      ingredients: [],
      steps: [],
      nutrition: null,
      allergens: [],
      sources: [],
      blocked: info.blocked,
      check: [],
      warnings: [...info.notes]
    };

    // The sharpest cover photo that exists. It goes to the browser as a data
    // URL so the page can crop it (a canvas can't read other sites' images).
    let inPhoto: string[] = [];
    const cover = async () => {
      let photo: FetchedImage | null = null;
      for (const u of req.body?.photo === false ? [] : info.photos) {
        photo = await fetchImage(u);
        if (photo) break;
      }
      if (!photo) return;
      draft.photos = [toDataUrl(photo)];
      const look = key ? await lookAtPhoto(photo, key, MODEL).catch((e) => (console.error('Looking at the photo failed:', e), null)) : null;
      draft.photoCrop = look?.crop ?? null;
      inPhoto = look?.foods ?? [];
    };

    let unnamed = false;
    const read = async () => {
      if (!info.texts.length) return;
      if (key) {
        try {
          const { dropped, unproven, mentioned, general, amountCleared: _, missed, ...x } = await extractRecipe(info, key, MODEL);
          Object.assign(draft, x, { title: x.title || draft.title });
          draft.suggest = [...missed, ...mentioned];
          draft.check = doubts({ ingredients: draft.ingredients, dropped, unproven, mentioned, general, missed, shots });
          unnamed = general.length > 0;
          return;
        } catch (e) {
          console.error('AI extraction failed:', e);
          draft.warnings.push(aiProblem(e));
        }
      } else {
        draft.warnings.push('No AI key is set up, so nutrition and allergens weren’t estimated.');
      }
      // Without the AI, a properly published recipe can still be copied exactly.
      const plain = readWithoutAi(info, parseIngredientLine);
      if (plain) {
        Object.assign(draft, plain);
        draft.check = doubts({ ingredients: draft.ingredients, shots, plain: true });
      }
    };

    await Promise.all([cover(), read()]);
    // A creator who writes a full list with amounts has named everything, so the photo has nothing to add.
    if (draft.ingredients.length && (unnamed || !draft.ingredients.some((i) => i.q))) draft.seen = notListed(inPhoto, draft.ingredients);
    // Only worth saying when the written parts weren't enough: hardly any amounts.
    if (info.unheard && draft.ingredients.filter((i) => i.q).length < 3) draft.warnings.push(info.unheard);
    const used = new Set(draft.ingredients.map((i) => i.from));
    draft.sources = info.texts.map(({ kind, label, url: u }) => ({ kind, label, ...(u ? { url: u } : {}), used: used.has(kind) }));
    res.json(draft);
  } catch (e) {
    next(e);
  }
});

// Unknown /api paths get a clear 404 instead of the web page.
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Errors: log the details here, send the browser a plain message.
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // A request that can't be read (broken or far too big) isn't a fault here.
  const status = (err as { status?: number } | null)?.status;
  if (status && status >= 400 && status < 500) {
    res.status(status).json({ error: status === 413 ? 'That’s too big to save. Try smaller photos.' : 'Cookmark couldn’t read that.' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong saving that. Try again in a moment.' });
});

// Online (after `npm run build`), this server also serves the website itself.
if (built) {
  // Files in assets/ have a new name whenever they change, so browsers can keep
  // them. The page itself and the offline helper (sw.js) are always re-checked.
  app.use('/assets', express.static(join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use('/fonts', express.static(join(dist, 'fonts'), { maxAge: '30d', fallthrough: false }));
  app.use(express.static(dist, { index: false, setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
  app.get('*', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(join(dist, 'index.html')));
}

// Without a password it only listens to this computer, never the Wi-Fi or the internet.
app.listen(PORT, loginRequired() ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(
    `Cookmark server on http://localhost:${PORT} (AI ${process.env.ANTHROPIC_API_KEY ? 'on' : 'off: add ANTHROPIC_API_KEY to .env'}, ` +
      `saving to ${process.env.DATABASE_URL ? 'the database' : 'the data folder'}, login ${loginRequired() ? 'on' : 'off'})`
  );
});
