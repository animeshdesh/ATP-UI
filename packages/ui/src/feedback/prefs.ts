import { useSyncExternalStore } from 'react';
import { DEFAULT_PREFS, type FeedbackPrefs } from './types';

const storageKey = (userKey: string | null) => `atp.prefs.${userKey ?? 'signed-out'}`;

/** Stored prefs for this person on this phone; defaults when storage is empty, broken or blocked. */
export function readPrefs(userKey: string | null): FeedbackPrefs {
  try {
    const raw = localStorage.getItem(storageKey(userKey));
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<Record<keyof FeedbackPrefs, unknown>>;
    const pick = (k: keyof FeedbackPrefs) =>
      typeof p[k] === 'boolean' ? (p[k] as boolean) : DEFAULT_PREFS[k];
    return { sounds: pick('sounds'), haptics: pick('haptics'), celebrations: pick('celebrations') };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function writePrefs(userKey: string | null, prefs: FeedbackPrefs) {
  try {
    localStorage.setItem(storageKey(userKey), JSON.stringify(prefs));
  } catch {
    // Private mode or blocked storage: the choice lasts for this visit only.
  }
}

const REDUCE = '(prefers-reduced-motion: reduce)';

/**
 * True when the browser can animate and the person hasn't asked for reduced motion. jsdom has no
 * matchMedia, so tests always see final states.
 */
export function motionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return !window.matchMedia(REDUCE).matches;
  } catch {
    return false;
  }
}

function subscribeMotion(onChange: () => void) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  try {
    const mq = window.matchMedia(REDUCE);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  } catch {
    return () => {};
  }
}

/** `motionAllowed()` that re-renders when the OS setting changes. */
export const useMotionOK = () => useSyncExternalStore(subscribeMotion, motionAllowed, () => false);
