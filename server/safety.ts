import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { safeLink } from '../src/lib/links';
import type { Recipe } from '../src/types';

// The site's general protections, kept in one place.

/** Counts tries per name (such as an address): `max` at most in `minutes`, then no more until the time is up. */
export function limit(max: number, minutes: number) {
  const seen = new Map<string, { count: number; until: number }>();
  const now = (name: string) => {
    const s = seen.get(name);
    return s && s.until > Date.now() ? s : undefined;
  };
  return {
    full: (name: string) => (now(name)?.count ?? 0) >= max,
    add(name: string) {
      // Forget old names, so thousands of addresses can't fill the memory.
      if (seen.size > 5000) for (const [k, s] of seen) if (s.until <= Date.now()) seen.delete(k);
      const s = now(name);
      if (s) s.count++;
      else seen.set(name, { count: 1, until: Date.now() + minutes * 60_000 });
    },
    clear: (name: string) => void seen.delete(name)
  };
}

/**
 * What the page may load and run (a "Content-Security-Policy"): only this
 * site's own code, so code slipped in from elsewhere is refused by the browser.
 * The one script written inside index.html is allowed by its fingerprint.
 */
export function pageRules(html: string): string {
  // (Browsers turn Windows line endings into plain ones before taking the fingerprint.)
  const own = [...html.replace(/\r\n?/g, '\n').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  return [
    "default-src 'self'",
    `script-src ${["'self'", ...own].join(' ')}`,
    "img-src 'self' data: blob: https:",
    'frame-src https://www.youtube-nocookie.com',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ');
}

export function headers(rules: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.set({
      'Content-Security-Policy': rules,
      // Browsers must not guess file types, and other sites can't put this one in a frame.
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
    });
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  };
}

/** With no password set, only this computer may use the site, not others on the Wi-Fi. */
export function thisComputerOnly(req: Request, res: Response, next: NextFunction) {
  if (/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host ?? '')) return next();
  res.status(403).json({ error: 'To use Cookmark from another device, set APP_PASSWORD in the .env file and start it again.' });
}

/** A recipe with anything that isn't a normal link or photo taken out. */
export function safeRecipe(r: Recipe): Recipe {
  const photo = (p: unknown) => typeof p === 'string' && (/^data:image\/(?:jpeg|png|webp|gif);base64,/.test(p) || /^\/(?!\/)/.test(p) || !!safeLink(p));
  return {
    ...r,
    link: safeLink(r.link),
    photos: r.photos.filter(photo),
    ...(Array.isArray(r.sources) ? { sources: r.sources.map(({ url, ...s }) => (safeLink(url) ? { ...s, url: safeLink(url) } : s)) } : {})
  };
}
