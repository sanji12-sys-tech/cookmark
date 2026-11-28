import 'dotenv/config';
import express from 'express';
import { gatherLink } from './sources';
import { extractRecipe } from './extract';
import { fetchImage, findDish, toDataUrl, type CropBox, type FetchedImage } from './photo';

// Small helper server for "Paste a link". The browser can't read YouTube
// pages itself, and the API key must stay off the page.

const app = express();
app.use(express.json({ limit: '100kb' }));

const PORT = Number(process.env.PORT) || 8787;
const MODEL = process.env.COOKMARK_MODEL || 'claude-sonnet-5-5';

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ai: !!process.env.ANTHROPIC_API_KEY, model: MODEL });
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

app.listen(PORT, () => {
  console.log(`Cookmark import server on http://localhost:${PORT} (AI ${process.env.ANTHROPIC_API_KEY ? 'on' : 'off: add ANTHROPIC_API_KEY to .env'})`);
});
