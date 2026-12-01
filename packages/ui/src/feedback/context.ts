import { createContext, use } from 'react';
import { DEFAULT_PREFS, type FeedbackKind, type FeedbackPrefs } from './types';

export interface FeedbackValue {
  prefs: FeedbackPrefs;
  setPrefs: (patch: Partial<FeedbackPrefs>) => void;
  /** Sound + haptic for what just happened, as far as this phone's prefs allow. */
  feedback: (kind: FeedbackKind) => void;
}

export const FeedbackContext = createContext<FeedbackValue | null>(null);

const noop = () => {};

/** `feedback('save')` after a save, `feedback('error')` on a clash, and so on. */
export const useFeedback = () => use(FeedbackContext)?.feedback ?? noop;

export function useFeedbackPrefs(): Pick<FeedbackValue, 'prefs' | 'setPrefs'> {
  const ctx = use(FeedbackContext);
  return ctx ?? { prefs: DEFAULT_PREFS, setPrefs: noop };
}
