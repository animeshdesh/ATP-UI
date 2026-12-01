import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { FeedbackContext } from './context';
import { playHaptic } from './haptic';
import { readPrefs, writePrefs } from './prefs';
import { playSound } from './sound';
import type { FeedbackKind, FeedbackPrefs } from './types';

/** Sounds, haptics and celebrations for one person on this phone (D-059). */
export function FeedbackProvider({
  userKey,
  children,
}: {
  userKey: string | null;
  children: ReactNode;
}) {
  const [stored, setStored] = useState(() => ({ userKey, prefs: readPrefs(userKey) }));
  // Another person signed in on this phone: their own prefs, read during render.
  const prefs = stored.userKey === userKey ? stored.prefs : readPrefs(userKey);

  const setPrefs = useCallback(
    (patch: Partial<FeedbackPrefs>) => {
      const next = { ...prefs, ...patch };
      writePrefs(userKey, next);
      setStored({ userKey, prefs: next });
    },
    [prefs, userKey],
  );
  const feedback = useCallback(
    (kind: FeedbackKind) => {
      if (prefs.sounds) playSound(kind);
      if (prefs.haptics) playHaptic(kind);
    },
    [prefs.sounds, prefs.haptics],
  );
  const value = useMemo(() => ({ prefs, setPrefs, feedback }), [prefs, setPrefs, feedback]);
  return <FeedbackContext value={value}>{children}</FeedbackContext>;
}
