import { MAX_PHOTOS, type CropBox } from '../types';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image'));
    img.src = src;
  });
}

/** Draws part of an image onto a canvas, at most `max` px on its long side, and returns a JPEG data URL. */
function drawToJpeg(
  img: HTMLImageElement,
  sx: number, sy: number, sw: number, sh: number,
  { max, quality, filter }: { max: number; quality: number; filter?: string }
): string {
  const scale = Math.min(1, max / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not available');
  if (filter) ctx.filter = filter;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

/** Shrinks an uploaded photo to at most `max` px on its long side, as a JPEG data URL. */
export async function resizeImage(file: File, max = 1600, quality = 0.9): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return drawToJpeg(img, 0, 0, img.width, img.height, { max, quality });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Gentle boost so food colours pop without looking fake. */
const COLOUR_BOOST = 'saturate(1.15) contrast(1.05)';

/**
 * Crops a video thumbnail to the finished dish (4:3, a little room around it)
 * and boosts the colours. With no box it keeps the whole photo, boosted.
 */
export async function cropToFood(src: string, box?: CropBox | null): Promise<string> {
  const img = await loadImage(src);
  const r = box ? foodCropRect(img.width, img.height, box) : { sx: 0, sy: 0, w: img.width, h: img.height };
  return drawToJpeg(img, r.sx, r.sy, r.w, r.h, { max: 1600, quality: 0.9, filter: COLOUR_BOOST });
}

/** The pixel area to keep from a W x H photo so the dish box fills a 4:3 frame. */
export function foodCropRect(W: number, H: number, box: CropBox) {
  // The dish box in pixels, padded 10% on each side.
  const pad = 0.1;
  let w = box.w * W * (1 + 2 * pad);
  let h = box.h * H * (1 + 2 * pad);
  const cx = (box.x + box.w / 2) * W;
  const cy = (box.y + box.h / 2) * H;

  // Grow to a 4:3 shape, no smaller than 45% of the width so it stays sharp,
  // and no bigger than the photo itself.
  const ratio = 4 / 3;
  if (w / h < ratio) w = h * ratio;
  else h = w / ratio;
  const minW = Math.min(W, H * ratio, W * 0.45);
  if (w < minW) {
    w = minW;
    h = w / ratio;
  }
  const fit = Math.min(1, W / w, H / h);
  w *= fit;
  h *= fit;

  const sx = Math.min(Math.max(0, cx - w / 2), W - w);
  const sy = Math.min(Math.max(0, cy - h / 2), H - h);
  return { sx, sy, w, h };
}

/** Screenshots to read, kept large enough for small text. */
export const filesToScreenshots = (files: File[]) => Promise.all(files.map((f) => resizeImage(f, 2000)));

export async function filesToPhotos(files: FileList | File[], existing: string[]): Promise<string[]> {
  const room = MAX_PHOTOS - existing.length;
  const picked = Array.from(files).slice(0, Math.max(0, room));
  const out = await Promise.all(picked.map((f) => resizeImage(f)));
  return existing.concat(out).slice(0, MAX_PHOTOS);
}
