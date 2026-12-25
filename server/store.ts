import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, rename, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';
import type { ExtraItem, PlanEntry, Recipe } from '../src/types';

// Where recipes, the week plan and photos are saved, so every device sees
// the same ones.
// - Online (DATABASE_URL set): a Postgres database, e.g. a free Neon one.
// - On your laptop (no DATABASE_URL): files in the data/ folder (not in Git).
// Photos are stored separately from recipes and served from /api/photos/<id>,
// so opening the app doesn't download every photo at once.

export interface Photo {
  mime: string;
  bytes: Buffer;
}

export interface Loaded {
  recipes: Recipe[];
  /** Recipe ids in the week. Kept next to `plan` so an older copy of the app still works. */
  week: string[];
  /** The same meals with their day and servings. */
  plan: PlanEntry[];
  extras: ExtraItem[];
  /** True until the app has been set up once. */
  fresh: boolean;
}

export interface Store {
  load(): Promise<Loaded>;
  saveRecipe(r: Recipe): Promise<void>;
  deleteRecipe(id: string): Promise<void>;
  savePlan(plan: PlanEntry[]): Promise<void>;
  saveExtras(items: ExtraItem[]): Promise<void>;
  markSetUp(): Promise<void>;
  addPhoto(p: Photo): Promise<string>;
  getPhoto(id: string): Promise<Photo | null>;
  /** Removes photos no recipe uses any more. */
  cleanPhotos(): Promise<void>;
}

const PHOTO_URL = /^\/api\/photos\/([\w-]+)$/;

/** Photo ids a set of recipes still uses. */
function usedPhotoIds(recipes: Recipe[]): Set<string> {
  const ids = new Set<string>();
  for (const r of recipes) for (const p of r.photos) {
    const m = p.match(PHOTO_URL);
    if (m) ids.add(m[1]);
  }
  return ids;
}

/** The plan for the saved week: days and servings where they're known, "any day" where they aren't. */
export function planFor(week: string[], saved: PlanEntry[]): PlanEntry[] {
  const byId = new Map(saved.map((p) => [p.id, p]));
  return week.map((id) => byId.get(id) ?? { id, day: null, servings: null });
}

/** Postgres, created on first run: no SQL to type in by hand. */
function pgStore(url: string): Store {
  // "verify-full" also checks it's really our database answering, not something in between.
  const sql = postgres(url, { ssl: 'verify-full', max: 5, idle_timeout: 20 });
  const ready = (async () => {
    await sql`create table if not exists recipes (id text primary key, data jsonb not null, created_at bigint not null)`;
    await sql`create table if not exists photos (id text primary key, mime text not null, data bytea not null)`;
    await sql`create table if not exists meta (key text primary key, value jsonb not null)`;
  })();

  return {
    async load() {
      await ready;
      const rows = await sql<{ data: Recipe }[]>`select data from recipes order by created_at desc`;
      const meta = await sql<{ key: string; value: unknown }[]>`select key, value from meta where key in ('week', 'plan', 'extras', 'setUp')`;
      const value = <T>(key: string, none: T) => (meta.find((m) => m.key === key)?.value as T | undefined) ?? none;
      const week = value<string[]>('week', []);
      return {
        recipes: rows.map((r) => r.data),
        week,
        plan: planFor(week, value<PlanEntry[]>('plan', [])),
        extras: value<ExtraItem[]>('extras', []),
        fresh: !meta.some((m) => m.key === 'setUp')
      };
    },
    async saveRecipe(r) {
      await ready;
      await sql`insert into recipes (id, data, created_at) values (${r.id}, ${sql.json(r as never)}, ${r.createdAt || Date.now()})
        on conflict (id) do update set data = excluded.data`;
    },
    async deleteRecipe(id) {
      await ready;
      await sql`delete from recipes where id = ${id}`;
    },
    async savePlan(plan) {
      await ready;
      const ids = plan.map((p) => p.id);
      await sql`insert into meta (key, value) values ('week', ${sql.json(ids)}), ('plan', ${sql.json(plan as never)})
        on conflict (key) do update set value = excluded.value`;
    },
    async saveExtras(items) {
      await ready;
      await sql`insert into meta (key, value) values ('extras', ${sql.json(items as never)}) on conflict (key) do update set value = excluded.value`;
    },
    async markSetUp() {
      await ready;
      await sql`insert into meta (key, value) values ('setUp', 'true') on conflict (key) do nothing`;
    },
    async addPhoto(p) {
      await ready;
      const id = randomUUID();
      await sql`insert into photos (id, mime, data) values (${id}, ${p.mime}, ${p.bytes})`;
      return id;
    },
    async getPhoto(id) {
      await ready;
      const [row] = await sql<{ mime: string; data: Buffer }[]>`select mime, data from photos where id = ${id}`;
      return row ? { mime: row.mime, bytes: row.data } : null;
    },
    async cleanPhotos() {
      await ready;
      const rows = await sql<{ data: Recipe }[]>`select data from recipes`;
      const keep = [...usedPhotoIds(rows.map((r) => r.data))];
      if (keep.length) await sql`delete from photos where id <> all(${keep})`;
      else await sql`delete from photos`;
    }
  };
}

/** Plain files in data/, for running on your laptop without a database. */
function fileStore(dir: string): Store {
  const file = join(dir, 'cookmark.json');
  const photoDir = join(dir, 'photos');
  type Saved = { recipes: Recipe[]; week: string[]; plan?: PlanEntry[]; extras?: ExtraItem[]; setUp: boolean };
  let cache: Saved | null = null;
  // Writes go one after another so two quick changes can't overwrite each other.
  let queue: Promise<void> = Promise.resolve();

  async function read(): Promise<Saved> {
    if (cache) return cache;
    await mkdir(photoDir, { recursive: true });
    cache = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : { recipes: [], week: [], setUp: false };
    return cache!;
  }
  function change(fn: (s: Saved) => void): Promise<void> {
    const done = queue.then(async () => {
      const s = await read();
      fn(s);
      // Written beside the real file, then swapped in, so a crash halfway
      // through can't leave a broken file.
      await writeFile(`${file}.new`, JSON.stringify(s));
      await rename(`${file}.new`, file);
    });
    // One failed write mustn't block the ones after it.
    queue = done.catch(() => {});
    return done;
  }

  return {
    async load() {
      const s = await read();
      return {
        recipes: [...s.recipes].sort((a, b) => b.createdAt - a.createdAt),
        week: s.week,
        plan: planFor(s.week, s.plan ?? []),
        extras: s.extras ?? [],
        fresh: !s.setUp
      };
    },
    saveRecipe: (r) => change((s) => {
      const i = s.recipes.findIndex((x) => x.id === r.id);
      if (i >= 0) s.recipes[i] = r;
      else s.recipes.push(r);
    }),
    deleteRecipe: (id) => change((s) => { s.recipes = s.recipes.filter((x) => x.id !== id); }),
    savePlan: (plan) => change((s) => { s.plan = plan; s.week = plan.map((p) => p.id); }),
    saveExtras: (items) => change((s) => { s.extras = items; }),
    markSetUp: () => change((s) => { s.setUp = true; }),
    async addPhoto(p) {
      await read();
      const id = randomUUID();
      await writeFile(join(photoDir, id), p.bytes);
      await writeFile(join(photoDir, `${id}.type`), p.mime);
      return id;
    },
    async getPhoto(id) {
      if (!/^[\w-]+$/.test(id) || !existsSync(join(photoDir, id))) return null;
      return { mime: await readFile(join(photoDir, `${id}.type`), 'utf8'), bytes: await readFile(join(photoDir, id)) };
    },
    async cleanPhotos() {
      const keep = usedPhotoIds((await read()).recipes);
      for (const f of await readdir(photoDir)) {
        if (!keep.has(f.replace(/\.type$/, ''))) await unlink(join(photoDir, f));
      }
    }
  };
}

export function openStore(): Store {
  const url = process.env.DATABASE_URL;
  return url ? pgStore(url) : fileStore(join(process.cwd(), 'data'));
}

/**
 * Moves any photos sent as data URLs (new uploads, imported covers) into the
 * photo store, and points the recipe at /api/photos/<id> instead.
 */
export async function storePhotos(store: Store, r: Recipe): Promise<Recipe> {
  const photos: string[] = [];
  for (const p of r.photos) {
    const m = p.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
    photos.push(m ? `/api/photos/${await store.addPhoto({ mime: m[1], bytes: Buffer.from(m[2], 'base64') })}` : p);
  }
  return { ...r, photos };
}
