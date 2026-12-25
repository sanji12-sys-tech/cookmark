import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { CropBox } from '../src/types';
import { openPublic, readBytes } from './web';

// Fetches the recipe's cover photo and asks Claude where the finished dish is
// in it, so the browser can crop in on the food instead of the creator.

export interface FetchedImage {
  base64: string;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
}

export async function fetchImage(url: string): Promise<FetchedImage | null> {
  try {
    const { res } = await openPublic(url, 'image/jpeg,image/png,image/webp', 10000);
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim();
    if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') return null;
    const { bytes, whole } = await readBytes(res, 10_000_000);
    return whole ? { base64: bytes.toString('base64'), mime: type } : null;
  } catch {
    return null;
  }
}

export function toDataUrl(img: FetchedImage): string {
  return `data:${img.mime};base64,${img.base64}`;
}

const SYSTEM = `You look at a cooking photo or video thumbnail and find the finished dish in it.
Give a box tightly around the plated or cooked food: x and y are its top-left corner, w and h its size, all as fractions of the image's width and height between 0 and 1.
Leave out people, faces, hands and text overlays where you can. If no cooked food is clearly visible, "dish" is null.`;

const n = { type: 'number' } as const;
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['dish'],
  properties: {
    dish: {
      anyOf: [
        { type: 'object', additionalProperties: false, required: ['x', 'y', 'w', 'h'], properties: { x: n, y: n, w: n, h: n } },
        { type: 'null' }
      ]
    }
  }
} as const;

const frac = (v: number) => Math.min(1, Math.max(0, v));

/** Where the dish is in the photo, or null if Claude sees no food. */
export async function findDish(img: FetchedImage, apiKey: string, model: string): Promise<CropBox | null> {
  const client = new Anthropic({ apiKey });
  const msg = await client.messages.parse({
    model,
    // The model thinks before answering; leave room for that plus the reply.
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
    ],
    output_config: { format: jsonSchemaOutputFormat(SCHEMA) }
  });
  const d = msg.stop_reason === 'end_turn' ? (msg.parsed_output as { dish: CropBox | null } | null)?.dish : null;
  if (!d) return null;
  const box = { x: frac(d.x), y: frac(d.y), w: frac(d.w), h: frac(d.h) };
  return Object.values(box).some(Number.isNaN) || box.w < 0.05 || box.h < 0.05 ? null : box;
}
