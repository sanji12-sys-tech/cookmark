import { useCallback, useEffect, useState } from 'react';

// Light or dark mode. Until you press the sun/moon button, Cookmark follows
// the device's own setting (and changes with it). Pressing the button saves
// your choice on this device. index.html sets the starting theme before the
// page draws; keep the two in step.

export type Theme = 'light' | 'dark';

const KEY = 'cookmark:theme';
const query = () => window.matchMedia('(prefers-color-scheme: dark)');

function saved(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function apply(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
  // Colours the iPhone status bar and browser bar to match.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1F1E1D' : '#FAF9F5');
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => saved() ?? (query().matches ? 'dark' : 'light'));

  useEffect(() => apply(theme), [theme]);

  // Follow the device while there's no saved choice.
  useEffect(() => {
    const q = query();
    const onChange = () => {
      if (!saved()) setTheme(q.matches ? 'dark' : 'light');
    };
    q.addEventListener('change', onChange);
    return () => q.removeEventListener('change', onChange);
  }, []);

  const toggle = useCallback(() => {
    setTheme((t) => {
      const next: Theme = t === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Storage blocked: it still switches, just isn't remembered.
      }
      return next;
    });
  }, []);

  return { theme, toggle };
}
