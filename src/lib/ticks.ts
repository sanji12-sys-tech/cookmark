import { useCallback, useEffect, useState } from 'react';

// Which shopping-list items you've ticked, saved in this browser so they
// survive the page reloading (iPhone Safari reloads tabs when you switch apps).
// They stay until you press "Clear ticks". Ticks are per device: ticking on
// your phone doesn't change the laptop, and it works without signal.

const KEY = 'cookmark:ticks';

function read(): Record<string, boolean> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

export function useTicks() {
  const [ticked, setTicked] = useState<Record<string, boolean>>(read);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(ticked));
    } catch {
      // Storage full or blocked (e.g. private browsing): ticks just won't be kept.
    }
  }, [ticked]);

  // If the list is open in two tabs, keep them in step.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => e.key === KEY && setTicked(read());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTick = useCallback((key: string, on: boolean) => {
    setTicked((t) => {
      const next = { ...t };
      if (on) next[key] = true;
      else delete next[key];
      return next;
    });
  }, []);

  const clearTicks = useCallback(() => setTicked({}), []);
  /** Puts ticks back, for Undo. */
  const restoreTicks = useCallback((t: Record<string, boolean>) => setTicked(t), []);

  return { ticked, setTick, clearTicks, restoreTicks };
}
