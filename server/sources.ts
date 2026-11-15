// Gathers what's publicly readable about a recipe link: title, creator,
// photos and any written text (description or caption) for Claude to read.

export type Source = 'YouTube' | 'Facebook' | 'Instagram' | 'Web';

export interface LinkInfo {
  source: Source;
  url: string;
  title: string;
  creator: string;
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

  // YouTube makes a main thumbnail plus three frames from the video.
  info.photos = [
    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    `https://i.ytimg.com/vi/${id}/hq1.jpg`,
    `https://i.ytimg.com/vi/${id}/hq2.jpg`,
    `https://i.ytimg.com/vi/${id}/hq3.jpg`
  ];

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

async function openGraph(url: string, source: Source): Promise<LinkInfo> {
  const info: LinkInfo = { source, url, title: '', creator: '', photos: [], text: '', notes: [] };
  try {
    const html = await fetchText(url);
    const m = metaTags(html);
    info.title = m['og:title'] || m['twitter:title'] || (html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '');
    info.title = decodeEntities(info.title).trim();
    info.text = m['og:description'] || m['description'] || m['twitter:description'] || '';
    const img = m['og:image'] || m['twitter:image'];
    if (img) info.photos = [img];
    // Instagram/Facebook titles often look like "Name on Instagram: ..." or "Page Name | Facebook".
    const on = info.title.match(/^(.+?)\s+(?:on|\|)\s+(Instagram|Facebook)/i);
    info.creator = m['og:site_name'] && !/instagram|facebook/i.test(m['og:site_name']) ? m['og:site_name'] : on?.[1] ?? '';
    if (!info.text) info.notes.push(`${source} didn't share the caption, so AI had less to go on. Check the ingredients.`);
  } catch (e) {
    info.notes.push(
      `${source} blocked the page (${e instanceof Error ? e.message : 'error'}). Fill in the details yourself, or try the YouTube version of the recipe.`
    );
  }
  if (source === 'Instagram' || source === 'Facebook') {
    info.notes.push(`${source} only shares one cover photo. Add up to 3 more yourself if you like.`);
  }
  return info;
}

export async function gatherLink(url: string): Promise<LinkInfo> {
  const source = sourceOf(url);
  if (source === 'YouTube') {
    const id = youtubeId(url);
    if (id) return youtube(url, id);
  }
  return openGraph(url, source);
}
