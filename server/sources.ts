import { Blocked, fetchPage, fetchText } from './web';
import { decodeEntities, findPageRecipe, htmlToText, ingredientLines, pageHead, type PageRecipe } from './recipePage';
import type { RecipeSource, Source } from '../src/types';

// Gathers everything a creator has written about a recipe, so the AI has real
// words to read instead of guessing. For a YouTube video that's:
//   1. the description
//   2. the recipe page the description links to
//   3. comments: the creator's own, plus any that write the recipe out
//   4. the captions, when YouTube allows it (it usually doesn't)
// For a TikTok it's the caption, the words typed on the video, the recipe page it
// links to and the subtitles.
// Instagram and Facebook tell apps to stay out, so their links aren't opened.
// Pages that refuse outside readers are reported, so you can paste them in.

/** One piece of text the AI may read, with a short id ("S1") it must point to. */
export interface SourceText extends RecipeSource {
  id: string;
  text: string;
  recipe?: PageRecipe;
}

export interface LinkInfo {
  source: Source;
  url: string;
  title: string;
  creator: string;
  /** Photo URLs to try, best first. */
  photos: string[];
  texts: SourceText[];
  /** Places that probably have the recipe but wouldn't let us read them. */
  blocked: { label: string; url: string }[];
  notes: string[];
  /** What to tell the user if the recipe turns out thin, because the spoken words couldn't be read. */
  unheard?: string;
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA, 'Accept-Language': 'en-AU,en;q=0.9' };

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^(?:www|m)\./, '');
  } catch {
    return '';
  }
};
const onSite = (host: string, sites: string[]) => sites.some((s) => host === s || host.endsWith(`.${s}`));

export function sourceOf(url: string): Source {
  const h = hostOf(url);
  if (onSite(h, ['instagram.com', 'instagr.am'])) return 'Instagram';
  if (onSite(h, ['facebook.com', 'fb.watch', 'fb.com'])) return 'Facebook';
  if (onSite(h, ['tiktok.com'])) return 'TikTok';
  if (onSite(h, ['youtube.com', 'youtu.be', 'youtube-nocookie.com'])) return 'YouTube';
  return 'Web';
}

export function youtubeId(url: string): string | null {
  if (sourceOf(url) !== 'YouTube') return null;
  const u = new URL(url);
  const id = hostOf(url) === 'youtu.be' ? u.pathname.split('/')[1] : u.searchParams.get('v') ?? u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]+)/)?.[1];
  return id && /^[\w-]{6,20}$/.test(id) ? id : null;
}

// --- Recipe links in a description ---------------------------------------

// Shops, socials and the like: never a recipe page.
const NOT_RECIPES = [
  'youtube.com', 'youtu.be', 'instagram.com', 'facebook.com', 'fb.com', 'tiktok.com', 'twitter.com', 'x.com', 'threads.net', 'pinterest.com', 'snapchat.com', 'discord.gg', 'discord.com',
  'amazon.com', 'amazon.com.au', 'amazon.co.uk', 'amzn.to', 'a.co', 'ebay.com', 'etsy.com', 'patreon.com', 'ko-fi.com', 'buymeacoffee.com', 'paypal.com', 'paypal.me', 'spotify.com', 'apple.com', 'epidemicsound.com', 'artlist.io', 'linktr.ee', 'beacons.ai', 'goo.gl'
];
const SAYS_RECIPE = /recipe|ingredients|full method|written|print/i;
const SHOPPING = /discount|coupon|shop|store|affiliate|cookbook|book|ref=|merch|sponsor|join\b/i;

// "https://site.com/recipe", or "site.com/recipe" without it (but not an email address).
const LINK = /https?:\/\/[^\s)\]>"']+|(?<![\w@./-])(?:[a-z0-9-]{2,40}\.){1,3}(?:com|net|org|co|au|uk|ca|nz|ph|me|blog|kitchen|recipes)\/[^\s)\]>"']+/gi;
// "BEEF RECIPES: https://…"
const OTHER_RECIPES = /^\W*(?!(?:full|the|written|printable|get)\b)[a-z][a-z ]{2,40}\brecipes?\s*[:\-–]\s*https?:/i;

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Links in a description that probably lead to the written recipe, likeliest first. */
export function recipeLinks(description: string, creator: string): string[] {
  const lines = description.split('\n');
  const scored = new Map<string, number>();
  // Several of these are a directory of the creator's other videos, not this recipe.
  const others = lines.filter((l) => OTHER_RECIPES.test(l));
  lines.forEach((line, n) => {
    for (const m of line.matchAll(LINK)) {
      const found = m[0].replace(/[.,;:!?]+$/, '');
      const url = /^https?:/i.test(found) ? found : `https://${found}`;
      if (!URL.canParse(url)) continue;
      const host = hostOf(url);
      if (!host || onSite(host, NOT_RECIPES)) continue;
      const path = new URL(url).pathname.replace(/\/+$/, '');
      // The words introducing the link: on its own line, or else the line above.
      const beside = line.replace(m[0], '').trim();
      const above = lines.slice(0, n).reverse().find((l) => l.trim()) ?? '';
      let score = 0;
      if (SAYS_RECIPE.test(beside || (/https?:/.test(above) ? '' : above))) score += 3;
      if (SAYS_RECIPE.test(path)) score += 2;
      const site = squash(host.split('.')[0]);
      if (site.length > 3 && (squash(creator).includes(site) || (squash(creator).length > 3 && site.includes(squash(creator))))) score += 2;
      if (path.split('-').length >= 3) score += 1;
      if (others.length > 3 && others.includes(line)) score -= 4;
      if (SHOPPING.test(url) || SHOPPING.test(beside)) score -= 4;
      // A site's front page is never the recipe itself.
      if (!path) continue;
      if (score >= 2) scored.set(url, Math.max(score, scored.get(url) ?? 0));
    }
  });
  return [...scored.entries()].sort((a, b) => b[1] - a[1]).map(([u]) => u).slice(0, 3);
}

/** A recipe web page as text: its published recipe if it has one, else the part around "Ingredients". */
async function readRecipePage(url: string): Promise<{ url: string; text: string; recipe?: PageRecipe; html: string } | null> {
  const page = await fetchPage(url);
  const recipe = findPageRecipe(page.html);
  if (recipe) {
    const text = [recipe.title, recipe.servings ? `Serves ${recipe.servings}` : '', recipe.minutes ? `Total time ${recipe.minutes} minutes` : '', 'Ingredients', ...recipe.ingredients, 'Method', ...recipe.steps].filter(Boolean).join('\n').slice(0, 30000);
    return { url: page.url, text, recipe, html: page.html };
  }
  const text = htmlToText(page.html);
  const at = text.search(/^.{0,20}ingredients/im);
  if (at < 0 || ingredientLines(text) < 3) return null;
  return { url: page.url, text: text.slice(Math.max(0, at - 500), at + 9000), html: page.html };
}

const blankInfo = (source: Source, url: string): LinkInfo => ({ source, url, title: '', creator: '', photos: [], texts: [], blocked: [], notes: [] });

/** Adds a piece of text to what was found, unless it's empty. */
function addText(info: LinkInfo, kind: SourceText['kind'], label: string, text: string, more: Partial<SourceText> = {}) {
  if (text.trim()) info.texts.push({ id: `S${info.texts.length + 1}`, kind, label, text, ...more });
}

/** Opens the recipe pages a creator links to. Ones that refuse are listed in `blocked`. */
async function addLinkedPages(info: LinkInfo, written: string) {
  const pages = await Promise.all(
    recipeLinks(written, info.creator).map(async (link) => {
      try {
        return await readRecipePage(link);
      } catch (e) {
        if (e instanceof Blocked) info.blocked.push({ label: hostOf(link), url: link });
        else console.warn(`Couldn't read ${link}:`, e instanceof Error ? e.message : e);
        return null;
      }
    })
  );
  for (const p of pages) if (p) addText(info, 'page', hostOf(p.url), p.text, { url: p.url, recipe: p.recipe });
}

// --- YouTube --------------------------------------------------------------

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Every value stored under `key`, anywhere inside a big nested object. */
function findAll(o: unknown, key: string, out: unknown[] = []): unknown[] {
  if (o && typeof o === 'object') {
    if (key in o) out.push((o as Record<string, unknown>)[key]);
    for (const v of Object.values(o)) findAll(v, key, out);
  }
  return out;
}

interface Comment {
  text: string;
  byCreator: boolean;
}

/** The top comments, loaded the way the video's own page loads them. */
async function topComments(html: string): Promise<Comment[]> {
  const data = JSON.parse(html.match(/var ytInitialData = (\{.*?\});<\/script>/s)?.[1] ?? 'null');
  const section = findAll(data, 'itemSectionRenderer').find((s) => (s as { sectionIdentifier?: string }).sectionIdentifier === 'comment-item-section');
  const token = (findAll(section, 'continuationCommand')[0] as { token?: string } | undefined)?.token;
  const clientVersion = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1];
  if (!token || !clientVersion) return [];
  const res = await fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion, hl: 'en' } }, continuation: token }),
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  type Payload = { properties?: { content?: { content?: string } }; author?: { isCreator?: boolean } };
  return (findAll(await res.json(), 'commentEntityPayload') as Payload[])
    .map((c) => ({ text: c.properties?.content?.content ?? '', byCreator: !!c.author?.isCreator }))
    .filter((c) => c.text);
}

/** The video's captions as plain text, or '' when YouTube won't share them. */
async function captions(html: string): Promise<string> {
  const tracks = JSON.parse(html.match(/"captionTracks":(\[.*?\])/)?.[1] ?? '[]') as { baseUrl: string; languageCode: string; kind?: string }[];
  // Typed-in English captions beat automatic ones.
  const t = tracks.filter((x) => x.languageCode.startsWith('en')).sort((a, b) => Number(a.kind === 'asr') - Number(b.kind === 'asr'))[0] ?? tracks[0];
  if (!t || hostOf(t.baseUrl) !== 'youtube.com') return '';
  const xml = await get(t.baseUrl);
  return [...xml.matchAll(/<text start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g)]
    .map((m) => decodeEntities(decodeEntities(m[2])).replace(/\s+/g, ' '))
    .join(' ');
}

/**
 * The description and comments through YouTube's official, free API. Needed
 * online: YouTube often turns away web servers that open its normal pages.
 */
async function officialApi(id: string, key: string): Promise<{ title: string; creator: string; description: string; comments: Comment[] }> {
  const call = async (path: string) => {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/${path}`, { headers: { 'X-Goog-Api-Key': key }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`YouTube API: HTTP ${res.status}`);
    return (await res.json()) as { items?: { snippet: Record<string, unknown> }[] };
  };
  const [video, threads] = await Promise.all([
    call(`videos?part=snippet&id=${id}`),
    // Comments can be switched off for a video; that's not a failure.
    call(`commentThreads?part=snippet&videoId=${id}&order=relevance&maxResults=50&textFormat=plainText`).catch(() => ({ items: [] }))
  ]);
  const v = video.items?.[0]?.snippet as { title: string; channelTitle: string; channelId: string; description: string } | undefined;
  if (!v) throw new Error('YouTube API: video not found');
  const comments = (threads.items ?? []).map((t) => {
    const c = (t.snippet.topLevelComment as { snippet: { textDisplay: string; authorChannelId?: { value: string } } }).snippet;
    return { text: c.textDisplay, byCreator: c.authorChannelId?.value === v.channelId };
  });
  return { title: v.title, creator: v.channelTitle, description: v.description, comments };
}

async function youtube(url: string, id: string): Promise<LinkInfo> {
  const watch = `https://www.youtube.com/watch?v=${id}`;
  const info = blankInfo('YouTube', url);
  const key = process.env.YOUTUBE_API_KEY;
  const [official, about, html] = await Promise.all([
    key ? officialApi(id, key).catch((e) => (console.error(e instanceof Error ? e.message : e), null)) : null,
    get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`).then((t) => JSON.parse(t) as { title?: string; author_name?: string }).catch(() => null),
    get(`${watch}&hl=en`).catch(() => '')
  ]);
  info.title = official?.title ?? about?.title ?? '';
  info.creator = official?.creator ?? about?.author_name ?? '';
  // Sharpest first. maxres (1280x720) only exists for some videos.
  info.photos = ['maxresdefault', 'sddefault', 'hqdefault'].map((n) => `https://i.ytimg.com/vi/${id}/${n}.jpg`);
  const written = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1];
  if (!official && written === undefined) {
    info.notes.push('YouTube didn’t let Cookmark open this video’s page, so its description and comments weren’t read.');
    info.blocked.push({ label: 'the video on YouTube', url: watch });
    return info;
  }

  let description = official?.description ?? '';
  if (!description && written) {
    try {
      description = JSON.parse(`"${written}"`);
    } catch {
      // An unreadable description is treated as an empty one.
    }
  }
  const [comments, spoken] = await Promise.all([
    official ? official.comments : topComments(html).catch((e) => (console.warn('Comments not read:', e), [] as Comment[])),
    captions(html).catch(() => '')
  ]);
  const byCreator = comments.filter((c) => c.byCreator).map((c) => c.text);
  // Viewers sometimes write the recipe out. Only keep comments that really look like a list.
  const byViewers = comments.filter((c) => !c.byCreator && ingredientLines(c.text) >= 4).slice(0, 2).map((c) => c.text);

  await addLinkedPages(info, [description, ...byCreator].join('\n'));
  addText(info, 'description', 'Video description', description, { url: watch });
  addText(info, 'creator-comment', 'Creator’s comment', byCreator.join('\n\n'), { url: watch });
  addText(info, 'captions', 'What’s said in the video', spoken, { url: watch });
  if (!spoken) info.unheard = 'YouTube didn’t share what’s said in this video, so only the written parts were read. To add the rest: on a computer, open the video, choose “Show transcript” under the description, copy it and paste it here.';
  addText(info, 'viewer-comment', 'A viewer’s comment', byViewers.join('\n\n'), { url: watch });
  return info;
}

// --- TikTok -----------------------------------------------------------------

export interface TikTokPost {
  caption: string;
  creator: string;
  cover: string;
  /** Words the creator typed onto the video, one per line. Some list the whole recipe only here. */
  onScreen: string;
  /** Address of the subtitles, or ''. */
  subtitles: string;
}

/** The post in a TikTok page's own data. 'gone' if it's private or removed, null if the page has no post in it. */
export function readTikTok(html: string): TikTokPost | 'gone' | null {
  type Item = {
    desc?: string;
    contents?: { desc?: string }[];
    author?: { nickname?: string; uniqueId?: string };
    video?: { cover?: string; subtitleInfos?: { Url?: string; LanguageCodeName?: string }[] };
    stickersOnItem?: { stickerText?: string[] }[];
    imagePost?: { images?: { imageURL?: { urlList?: string[] } }[] };
  };
  let detail: { statusCode?: number; itemInfo?: { itemStruct?: Item } } | undefined;
  try {
    const json = html.match(/<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    detail = JSON.parse(json ?? 'null')?.__DEFAULT_SCOPE__?.['webapp.video-detail'];
  } catch {
    return null;
  }
  const item = detail?.itemInfo?.itemStruct;
  if (!item) return detail?.statusCode ? 'gone' : null;
  // `contents` keeps the caption's line breaks; `desc` runs it all together.
  const lines = (item.contents ?? []).map((c) => c.desc ?? '').join('\n');
  const typed = (item.stickersOnItem ?? []).flatMap((s) => s.stickerText ?? []).map((t) => t.replace(/\s+/g, ' ').trim());
  const subs = (item.video?.subtitleInfos ?? []).filter((s) => s.Url);
  return {
    caption: (lines.trim() ? lines : item.desc ?? '').trim(),
    onScreen: [...new Set(typed)].filter(Boolean).join('\n'),
    creator: item.author?.nickname || item.author?.uniqueId || '',
    cover: item.video?.cover || item.imagePost?.images?.[0]?.imageURL?.urlList?.[0] || '',
    subtitles: (subs.find((s) => /^en/i.test(s.LanguageCodeName ?? '')) ?? subs[0])?.Url ?? ''
  };
}

/** Subtitles without their times: just the words. */
export const vttText = (vtt: string) =>
  decodeEntities(
    vtt
      .split(/\r?\n/)
      .filter((l) => l.trim() && !/^(?:WEBVTT|NOTE\b|\d+$)|-->/.test(l.trim()))
      .join(' ')
      .replace(/<[^<>]+>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim();

async function tiktok(url: string): Promise<LinkInfo> {
  const info = blankInfo('TikTok', url);
  let page: { url: string; html: string };
  try {
    page = await fetchPage(url);
  } catch (e) {
    console.warn('TikTok not read:', e instanceof Error ? e.message : e);
    info.blocked.push({ label: 'this TikTok', url });
    return info;
  }
  // Short links lead to the full address; the part after "?" is only tracking.
  const at = new URL(page.url);
  if (!onSite(hostOf(page.url), ['tiktok.com']) || !/\/(?:video|photo)\/\d+/.test(at.pathname)) {
    info.notes.push('That TikTok link doesn’t lead to a video. In TikTok, open the video, tap Share, then Copy link.');
    return info;
  }
  info.url = at.origin + at.pathname;
  const post = readTikTok(page.html);
  if (post === 'gone') {
    info.notes.push('TikTok says this video is private or has been removed.');
    return info;
  }
  if (!post) {
    info.blocked.push({ label: 'this TikTok', url: info.url });
    return info;
  }
  info.creator = post.creator;
  info.title = post.caption.split('\n')[0].replace(/#\S+/g, '').trim().slice(0, 100);
  if (post.cover) info.photos = [post.cover];
  const spoken = post.subtitles ? await fetchText(post.subtitles).then(vttText).catch((e) => (console.warn('TikTok subtitles not read:', e instanceof Error ? e.message : e), '')) : '';
  await addLinkedPages(info, post.caption);
  addText(info, 'description', 'TikTok caption', post.caption, { url: info.url });
  addText(info, 'onscreen', 'Words on the screen', post.onScreen, { url: info.url });
  addText(info, 'captions', 'What’s said in the video', spoken, { url: info.url });
  if (!spoken) info.unheard = 'This TikTok has no subtitles, so Cookmark couldn’t check what’s said in it. If the creator put the recipe in the comments, copy it and paste it here.';
  return info;
}

// --- Any other recipe website ---------------------------------------------

async function website(url: string): Promise<LinkInfo> {
  const info: LinkInfo = { ...blankInfo('Web', url), creator: hostOf(url) };
  try {
    const p = await readRecipePage(url);
    if (!p) {
      info.notes.push('Cookmark couldn’t find a written recipe on that page.');
      return info;
    }
    const head = pageHead(p.html);
    info.title = p.recipe?.title || head.title.split(/\s[|–-]\s/)[0].trim();
    info.creator = p.recipe?.creator || info.creator;
    const image = p.recipe?.image || head.image;
    if (/^https?:/.test(image)) info.photos = [image];
    info.texts.push({ id: 'S1', kind: 'page', label: hostOf(p.url), url: p.url, text: p.text, recipe: p.recipe });
  } catch (e) {
    if (e instanceof Blocked) info.blocked.push({ label: hostOf(url), url });
    else info.notes.push('Cookmark couldn’t open that page. Check the link, or paste the recipe text instead.');
  }
  return info;
}

/** What you handed over yourself: pasted text, and the words read from screenshots. */
export interface Given {
  pasted?: string;
  screenshots?: string;
}

/** Reads a link, plus anything you handed over yourself. Null for sites that can't be read. */
export async function gatherLink(url: string, { pasted = '', screenshots = '' }: Given = {}): Promise<LinkInfo | null> {
  let info: LinkInfo;
  if (!url) {
    info = blankInfo('Web', '');
  } else {
    const kind = sourceOf(url);
    const id = youtubeId(url);
    if (kind === 'YouTube' && id) info = await youtube(url, id);
    else if (kind === 'TikTok') info = await tiktok(url);
    else if (kind === 'Web') info = await website(url);
    else if (pasted || screenshots) info = blankInfo(kind, url);
    else return null;
  }
  // What you hand over comes first: you picked it, so it's the best evidence.
  if (screenshots.trim()) {
    info.texts.unshift({ id: 'P1', kind: 'screenshot', label: 'Your screenshots', text: screenshots.trim() });
  }
  if (pasted.trim()) {
    info.texts.unshift({ id: 'S0', kind: 'pasted', label: 'Text you pasted', text: pasted.trim().slice(0, 60000) });
  }
  return info;
}
