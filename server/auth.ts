import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

// A single password for the whole app (APP_PASSWORD), since it's just for you.
// After you log in, the browser keeps a signed cookie for a year, so you
// don't have to type it again on that device.
// With no APP_PASSWORD (running on your laptop), there's no login.

const COOKIE = 'cookmark_auth';
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const password = () => process.env.APP_PASSWORD ?? '';
export const loginRequired = () => password() !== '';

// The cookie holds a signature of the password, so changing APP_PASSWORD
// logs every device out.
function token(): string {
  const secret = process.env.SESSION_SECRET || password();
  return createHmac('sha256', secret).update(`cookmark:${password()}`).digest('hex');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function cookieValue(req: Request): string {
  const raw = req.headers.cookie ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return '';
}

export function isLoggedIn(req: Request): boolean {
  return !loginRequired() || same(cookieValue(req), token());
}

/** Blocks the API until you've logged in. */
export function requireLogin(req: Request, res: Response, next: NextFunction) {
  if (isLoggedIn(req)) return next();
  res.status(401).json({ error: 'Please log in.' });
}

// Slows down password guessing: at most 10 wrong tries per 15 minutes per address.
const misses = new Map<string, { count: number; until: number }>();

export function login(req: Request, res: Response) {
  const ip = req.ip ?? 'unknown';
  const now = Date.now();
  const m = misses.get(ip);
  if (m && m.until > now && m.count >= 10) {
    res.status(429).json({ error: 'Too many wrong tries. Wait 15 minutes and try again.' });
    return;
  }
  if (!loginRequired() || same(String(req.body?.password ?? ''), password())) {
    misses.delete(ip);
    res.cookie(COOKIE, token(), {
      httpOnly: true,
      sameSite: 'lax',
      // Online the site is https, so the cookie is only ever sent encrypted.
      secure: req.secure,
      maxAge: YEAR_MS
    });
    res.json({ ok: true });
    return;
  }
  misses.set(ip, { count: (m && m.until > now ? m.count : 0) + 1, until: now + 15 * 60 * 1000 });
  res.status(401).json({ error: 'That password isn’t right.' });
}
