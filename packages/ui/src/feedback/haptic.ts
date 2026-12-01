import type { FeedbackKind } from './types';

/** Vibration patterns in ms (Android and other browsers with the Vibration API). */
const PATTERNS: Record<FeedbackKind, number | number[]> = {
  tap: 8,
  save: 12,
  stamp: [10, 30, 10],
  success: [12, 40, 12, 40, 24],
  error: [30, 40, 30],
};

const isIos = () =>
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

let iosSwitch: HTMLLabelElement | null = null;

/**
 * iPhone has no Vibration API. Safari 18+ plays the system haptic when a switch-style checkbox
 * (`<input type="checkbox" switch>`) toggles, so we toggle a hidden one. Undocumented behaviour:
 * older iOS versions simply stay silent.
 */
function iosTick() {
  if (!iosSwitch) {
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText =
      'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    iosSwitch = label;
  }
  const focused = document.activeElement as HTMLElement | null;
  iosSwitch.click();
  if (focused && focused !== document.activeElement) focused.focus({ preventScroll: true });
}

export function playHaptic(kind: FeedbackKind) {
  if (typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(PATTERNS[kind]);
    else if (isIos()) iosTick();
  } catch {
    // Haptics are a nicety.
  }
}
