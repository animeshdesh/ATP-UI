/** What just happened, for sound and haptics (D-059). */
export type FeedbackKind = 'tap' | 'save' | 'stamp' | 'success' | 'error';

/** Per person, per phone. */
export interface FeedbackPrefs {
  sounds: boolean;
  haptics: boolean;
  celebrations: boolean;
}

export const DEFAULT_PREFS: FeedbackPrefs = { sounds: true, haptics: true, celebrations: true };
