import { useEffect, useLayoutEffect, useState } from 'react';

// Every screen has its own address (cookmark/#/recipe/adobo), so the back
// button and iPhone's back swipe work, and a recipe can be bookmarked.

export type Route =
  | { page: 'library' | 'week' | 'shop' | 'add' }
  | { page: 'recipe' | 'edit' | 'recheck' | 'cook'; id: string };

function parse(hash: string): Route {
  const [page, id] = hash.replace(/^#\/?/, '').split('/');
  if (id && (page === 'recipe' || page === 'edit' || page === 'recheck' || page === 'cook')) return { page, id: decodeURIComponent(id) };
  return { page: page === 'week' || page === 'shop' || page === 'add' ? page : 'library' };
}

export const href = {
  library: '#/',
  week: '#/week',
  shop: '#/shop',
  add: '#/add',
  recipe: (id: string) => `#/recipe/${encodeURIComponent(id)}`,
  edit: (id: string) => `#/edit/${encodeURIComponent(id)}`,
  recheck: (id: string) => `#/recheck/${encodeURIComponent(id)}`,
  cook: (id: string) => `#/cook/${encodeURIComponent(id)}`
};

// Whether the screen being shown was opened by a tap, or by going back.
let forward = false;
let moves = 0;
const scrolls = new Map<string, number>();

export function go(to: string, { replace = false } = {}) {
  forward = true;
  if (replace) {
    moves--; // no new entry in the history, so nothing to go back to
    window.location.replace(to);
  }
  else window.location.hash = to;
}

/** Goes back if you came from another Cookmark screen, else to the given one. */
export function back(otherwise: string) {
  if (moves > 0) window.history.back();
  else go(otherwise, { replace: true });
}

document.addEventListener('click', (e) => {
  if ((e.target as Element | null)?.closest?.('a[href^="#/"]')) forward = true;
});
window.history.scrollRestoration = 'manual';

export function useRoute(): Route {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    // Keep each screen's place as you scroll, to return to it on "back".
    const onScroll = () => scrolls.set(window.location.hash, window.scrollY);
    const onChange = () => {
      moves += forward ? 1 : -1;
      setHash(window.location.hash);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('hashchange', onChange);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('hashchange', onChange);
    };
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, forward ? 0 : scrolls.get(hash) ?? 0);
    forward = false;
  }, [hash]);
  return parse(hash);
}
