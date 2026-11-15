import { MAX_PHOTOS } from '../types';

/** Shrinks an uploaded photo to at most `max` px on its long side, as a JPEG data URL. */
export function resizeImage(file: File, max = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas not available'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image'));
    };
    img.src = url;
  });
}

export async function filesToPhotos(files: FileList | File[], existing: string[]): Promise<string[]> {
  const room = MAX_PHOTOS - existing.length;
  const picked = Array.from(files).slice(0, Math.max(0, room));
  const out = await Promise.all(picked.map((f) => resizeImage(f)));
  return existing.concat(out).slice(0, MAX_PHOTOS);
}
