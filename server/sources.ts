// Gathers what's publicly readable about a recipe link: title, creator,
// photos and any written text (description or caption) for Claude to read.

export type Source = 'YouTube' | 'Facebook' | 'Instagram' | 'Web';

export interface LinkInfo {
  source: Source;
  url: string;
  title: string;
  creator: string;
  /** Photo URLs to try, best first. */
  photos: string[];
  /** Description or caption text, if we could get it. */
  text: string;
  notes: string[];
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

export function sourceOf(url: string): Source {
  if (/instagram\.com|instagr\.am/i.test(url)) return 'Instagram';
  if (/facebook\.com|fb\.watch|fb\.com/i.test(url)) return 'Facebook';
  if (/youtube\.com|youtu\.be/i.test(url)) return 'YouTube';
  return 'Web';
}

export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const m = u.pathname.match(/\/(shorts|embed|live)\/([\w-]{6,})/);
    return m ? m[2] : null;
  } catch {
    return null;
  }
}

async function fetchText(url: string, timeoutMs = 10000): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en-AU,en;q=0.9' },
      redirect: 'follow',
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

function metaTags(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /<meta\s+[^>]*>/gi;
  for (const tag of html.match(re) ?? []) {
    const key = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1];
    const val = tag.match(/content\s*=\s*["']([^"']*)["']/i)?.[1];
    if (key && val && !(key in out)) out[key.toLowerCase()] = decodeEntities(val);
  }
  return out;
}

async function youtube(url: string, id: string): Promise<LinkInfo> {
  const info: LinkInfo = { source: 'YouTube', url, title: '', creator: '', photos: [], text: '', notes: [] };

  // Official oEmbed: title + channel name, no API key needed.
  try {
    const o = JSON.parse(await fetchText(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`));
    info.title = o.title ?? '';
    info.creator = o.author_name ?? '';
  } catch {
    info.notes.push("Couldn't read the video's title from YouTube.");
  }

  // The main thumbnail, sharpest first: maxres (1280x720) only exists for
  // some videos, sd is 640x480, hq is 480x360. The auto frames (hq1-3.jpg)
  // are only 120x90, so they look blurry and aren't used.
  info.photos = ['maxresdefault', 'sddefault', 'hqdefault'].map((n) => `https://i.ytimg.com/vi/${id}/${n}.jpg`);

  // The description often lists the ingredients.
  try {
    const html = await fetchText(`https://www.youtube.com/watch?v=${id}&hl=en`);
    const m = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
    if (m) info.text = JSON.parse(`"${m[1]}"`);
    if (!info.title) info.title = metaTags(html)['og:title'] ?? '';
  } catch {
    info.notes.push("Couldn't read the video description, so ingredients may be incomplete.");
  }
  return info;
}

/** Only YouTube is supported for now: Facebook and Instagram block outside readers too often. */
export async function gatherLink(url: string): Promise<LinkInfo | null> {
  const id = sourceOf(url) === 'YouTube' ? youtubeId(url) : null;
  return id ? youtube(url, id) : null;
}
