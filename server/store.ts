import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';
import type { Recipe } from '../src/types';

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

export interface Store {
  /** All recipes and the week plan. `fresh` is true until the app has been set up once. */
  load(): Promise<{ recipes: Recipe[]; week: string[]; fresh: boolean }>;
  saveRecipe(r: Recipe): Promise<void>;
  deleteRecipe(id: string): Promise<void>;
  saveWeek(ids: string[]): Promise<void>;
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

/** Postgres, created on first run: no SQL to type in by hand. */
function pgStore(url: string): Store {
  const sql = postgres(url, { ssl: 'require', max: 5, idle_timeout: 20 });
  const ready = (async () => {
    await sql`create table if not exists recipes (id text primary key, data jsonb not null, created_at bigint not null)`;
    await sql`create table if not exists photos (id text primary key, mime text not null, data bytea not null)`;
    await sql`create table if not exists meta (key text primary key, value jsonb not null)`;
  })();

  return {
    async load() {
      await ready;
      const rows = await sql<{ data: Recipe }[]>`select data from recipes order by created_at desc`;
      const meta = await sql<{ key: string; value: unknown }[]>`select key, value from meta where key in ('week', 'setUp')`;
      const week = (meta.find((m) => m.key === 'week')?.value as string[] | undefined) ?? [];
      return { recipes: rows.map((r) => r.data), week, fresh: !meta.some((m) => m.key === 'setUp') };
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
    async saveWeek(ids) {
      await ready;
      await sql`insert into meta (key, value) values ('week', ${sql.json(ids)}) on conflict (key) do update set value = excluded.value`;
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
  type Saved = { recipes: Recipe[]; week: string[]; setUp: boolean };
  let cache: Saved | null = null;
  // Writes go one after another so two quick changes can't overwrite each other.
  let queue = Promise.resolve();

  async function read(): Promise<Saved> {
    if (cache) return cache;
    await mkdir(photoDir, { recursive: true });
    cache = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : { recipes: [], week: [], setUp: false };
    return cache!;
  }
  function change(fn: (s: Saved) => void): Promise<void> {
    queue = queue.then(async () => {
      const s = await read();
      fn(s);
      await writeFile(file, JSON.stringify(s));
    });
    return queue;
  }

  return {
    async load() {
      const s = await read();
      return { recipes: [...s.recipes].sort((a, b) => b.createdAt - a.createdAt), week: s.week, fresh: !s.setUp };
    },
    saveRecipe: (r) => change((s) => {
      const i = s.recipes.findIndex((x) => x.id === r.id);
      if (i >= 0) s.recipes[i] = r;
      else s.recipes.push(r);
    }),
    deleteRecipe: (id) => change((s) => { s.recipes = s.recipes.filter((x) => x.id !== id); }),
    saveWeek: (ids) => change((s) => { s.week = ids; }),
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
    const m = p.match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
    photos.push(m ? `/api/photos/${await store.addPhoto({ mime: m[1], bytes: Buffer.from(m[2], 'base64') })}` : p);
  }
  return { ...r, photos };
}
