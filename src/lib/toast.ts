import { useSyncExternalStore } from 'react';

// The short message at the bottom of the screen, with an optional Undo.

export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

let current: Toast | null = null;
let timer = 0;
const listeners = new Set<() => void>();
const show = (t: Toast | null) => {
  current = t;
  listeners.forEach((l) => l());
};

export function toast(text: string, action?: Toast['action'], ms = action ? 7000 : 3500) {
  window.clearTimeout(timer);
  show({ id: Date.now(), text, action });
  timer = window.setTimeout(() => show(null), ms);
}
export const closeToast = () => show(null);

export const useToast = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  }, () => current);
