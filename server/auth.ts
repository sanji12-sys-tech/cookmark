import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { limit } from './safety';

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

/** Compares without giving away, by how long it takes, how close a guess was. */
function same(a: string, b: string): boolean {
  const mix = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(mix(a), mix(b));
}

function cookieValue(req: Request): string {
  const raw = req.headers.cookie ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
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

// Slows down password guessing: 10 wrong tries per 15 minutes from one address,
// and 100 an hour from everywhere together, since a guesser can use many
// addresses. Devices already logged in aren't affected.
const perAddress = limit(10, 15);
const everyone = limit(100, 60);

export function login(req: Request, res: Response) {
  const ip = req.ip ?? 'unknown';
  if (perAddress.full(ip) || everyone.full('all')) {
    res.status(429).json({ error: `Too many wrong tries. Wait ${perAddress.full(ip) ? '15 minutes' : 'an hour'} and try again.` });
    return;
  }
  if (!loginRequired() || same(String(req.body?.password ?? ''), password())) {
    perAddress.clear(ip);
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
  perAddress.add(ip);
  everyone.add('all');
  res.status(401).json({ error: 'That password isn’t right.' });
}
