import { useCallback, useEffect, useRef, useState } from 'react';

// The meal you're cooking right now: which step you're on and any timers.
// Kept in this browser, so locking the phone or a reload doesn't lose it.

const KEY = 'cookmark:cooking';
const STALE_MS = 12 * 3600 * 1000;

export interface Timer {
  id: number;
  label: string;
  step: number;
  endsAt: number;
  rang?: boolean;
}

export interface Cooking {
  id: string;
  step: number;
  makes: number;
  timers: Timer[];
  at: number;
}

/** The meal in progress, if there is one from the last few hours. */
export function currentCooking(): Cooking | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Cooking | null;
    return c && Date.now() - c.at < STALE_MS ? c : null;
  } catch {
    return null;
  }
}

export function keepCooking(c: Cooking | null) {
  try {
    if (c) localStorage.setItem(KEY, JSON.stringify({ ...c, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: cook mode still works, it just starts over after a reload.
  }
}

// iPhone only allows sound that starts from a tap, so the first timer you
// start also switches the sound on.
let audio: AudioContext | null = null;
export function readySound() {
  try {
    audio ??= new AudioContext();
    audio.resume();
  } catch {
    // No sound on this device; the timer still shows.
  }
}
function ring() {
  navigator.vibrate?.([300, 150, 300, 150, 300]);
  if (!audio) return;
  for (let n = 0; n < 6; n++) {
    const at = audio.currentTime + n * 0.45;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = n % 2 ? 660 : 880;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.4);
  }
}

export function useCooking(id: string, makes: number) {
  const [cooking, setCooking] = useState<Cooking>(() => {
    const c = currentCooking();
    return c?.id === id ? c : { id, step: 0, makes, timers: [], at: Date.now() };
  });
  const [now, setNow] = useState(Date.now);
  const done = useRef(false);
  useEffect(() => {
    if (!done.current) keepCooking(cooking);
  }, [cooking]);

  const running = cooking.timers.length > 0;
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      setCooking((c) => {
        if (!c.timers.some((x) => !x.rang && x.endsAt <= t)) return c;
        return { ...c, timers: c.timers.map((x) => (x.endsAt <= t ? { ...x, rang: true } : x)) };
      });
    };
    tick();
    const every = window.setInterval(tick, 500);
    return () => window.clearInterval(every);
  }, [running]);

  const rung = cooking.timers.filter((t) => t.rang).length;
  const rungBefore = useRef(rung);
  useEffect(() => {
    if (rung > rungBefore.current) ring();
    rungBefore.current = rung;
  }, [rung]);

  // Keeps the screen on while you cook. iPhone drops this whenever you leave the app.
  useEffect(() => {
    let lock: { release(): Promise<void> } | undefined;
    let left = false;
    const stayAwake = async () => {
      if (document.visibilityState !== 'visible') return;
      lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
      if (left) lock?.release();
    };
    stayAwake();
    document.addEventListener('visibilitychange', stayAwake);
    return () => {
      left = true;
      document.removeEventListener('visibilitychange', stayAwake);
      lock?.release();
    };
  }, []);

  return {
    cooking,
    now,
    goTo: useCallback((step: number) => setCooking((c) => ({ ...c, step })), []),
    startTimer: useCallback((label: string, seconds: number) => {
      readySound();
      setNow(Date.now());
      setCooking((c) => ({ ...c, timers: [...c.timers, { id: Date.now(), label, step: c.step, endsAt: Date.now() + seconds * 1000 }] }));
    }, []),
    stopTimer: useCallback((timer: number) => setCooking((c) => ({ ...c, timers: c.timers.filter((t) => t.id !== timer) })), []),
    finish: useCallback(() => {
      done.current = true;
      keepCooking(null);
    }, [])
  };
}
