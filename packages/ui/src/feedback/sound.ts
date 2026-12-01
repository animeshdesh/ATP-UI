import type { FeedbackKind } from './types';

/*
 * Short synthesized sounds (D-059): no audio files to download or precache. The AudioContext is
 * created on the first call, which always follows a tap, so browsers allow it to start.
 */

interface Tone {
  /** Frequency in Hz. */
  f: number;
  /** Start offset in seconds. */
  t: number;
  /** Length in seconds. */
  d: number;
  type?: OscillatorType;
  /** Peak gain (kept low: the apps are used on the clinic floor). */
  g?: number;
  /** Glide to this frequency over the tone. */
  to?: number;
}

const SOUNDS: Record<FeedbackKind, Tone[]> = {
  tap: [{ f: 1200, t: 0, d: 0.035, type: 'square', g: 0.025 }],
  save: [
    { f: 660, t: 0, d: 0.09, type: 'triangle', g: 0.09 },
    { f: 990, t: 0.07, d: 0.14, type: 'triangle', g: 0.09 },
  ],
  stamp: [{ f: 190, t: 0, d: 0.1, type: 'square', g: 0.05, to: 80 }],
  success: [
    { f: 523.25, t: 0, d: 0.12, type: 'triangle', g: 0.08 },
    { f: 659.25, t: 0.1, d: 0.12, type: 'triangle', g: 0.08 },
    { f: 783.99, t: 0.2, d: 0.12, type: 'triangle', g: 0.08 },
    { f: 1046.5, t: 0.3, d: 0.3, type: 'triangle', g: 0.09 },
  ],
  error: [
    { f: 220, t: 0, d: 0.12, type: 'sawtooth', g: 0.035 },
    { f: 165, t: 0.13, d: 0.18, type: 'sawtooth', g: 0.035 },
  ],
};

type AudioCtor = typeof AudioContext;
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor: AudioCtor | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

export function playSound(kind: FeedbackKind) {
  const ac = audio();
  if (!ac) return;
  try {
    const now = ac.currentTime + 0.005;
    for (const n of SOUNDS[kind]) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const start = now + n.t;
      const end = start + n.d;
      osc.type = n.type ?? 'sine';
      osc.frequency.setValueAtTime(n.f, start);
      if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, end);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(n.g ?? 0.06, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(ac.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    }
  } catch {
    // Audio is a nicety; never let it break a save.
  }
}
