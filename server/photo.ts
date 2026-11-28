import Anthropic from '@anthropic-ai/sdk';

// Fetches the recipe's cover photo and asks Claude where the finished dish is
// in it, so the browser can crop in on the food instead of the creator.

/** Fractions of the image (0 to 1): left, top, width, height. */
export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FetchedImage {
  base64: string;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
}

export async function fetchImage(url: string, timeoutMs = 10000): Promise<FetchedImage | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim();
    const mime = type === 'image/png' || type === 'image/webp' ? type : 'image/jpeg';
    const buf = Buffer.from(await res.arrayBuffer());
    return { base64: buf.toString('base64'), mime };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export function toDataUrl(img: FetchedImage): string {
  return `data:${img.mime};base64,${img.base64}`;
}

const SYSTEM = `You look at a cooking video's thumbnail and find the finished dish in it.
Reply with ONE JSON object only, no prose:
{"dish": {"x": n, "y": n, "w": n, "h": n}} where x, y are the top-left corner and w, h the size of a box tightly around the plated or cooked food, all as fractions of the image width/height between 0 and 1.
Leave out people, faces, hands and text overlays where you can. If no cooked food is clearly visible, reply {"dish": null}.`;

const frac = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : NaN;
};

/** Where the dish is in the photo, or null if Claude sees no food. Asks twice if the first reply can't be read. */
export async function findDish(img: FetchedImage, apiKey: string, model: string): Promise<CropBox | null> {
  const client = new Anthropic({ apiKey });
  for (let attempt = 0; attempt < 2; attempt++) {
    const found = await askOnce(client, img, model);
    if (found !== undefined) return found;
  }
  return null;
}

/** The box, null for "no food", or undefined if the reply wasn't readable JSON. */
async function askOnce(client: Anthropic, img: FetchedImage, model: string): Promise<CropBox | null | undefined> {
  const msg = await client.messages.create({
    model,
    // The model thinks before answering; leave room for that plus the JSON.
    max_tokens: 16000,
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: img.mime, data: img.base64 } },
          { type: 'text', text: 'Where is the finished dish?' }
        ]
      }
    ]
  });
  const raw = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  let d;
  try {
    d = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)).dish;
  } catch {
    console.warn(`Unreadable reply when finding the dish (stop: ${msg.stop_reason}, blocks: ${msg.content.map((b) => b.type).join(',')}):`, raw.slice(0, 200));
    return undefined;
  }
  if (!d) return null;
  const box = { x: frac(d.x), y: frac(d.y), w: frac(d.w), h: frac(d.h) };
  if (Object.values(box).some(Number.isNaN) || box.w < 0.05 || box.h < 0.05) return null;
  return box;
}
