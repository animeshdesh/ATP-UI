import { useCallback } from 'react';
import { useFeedback, useFeedbackPrefs } from './feedback/context';
import { motionAllowed } from './feedback/prefs';

/** Palette squares only (closed palette, square corners). */
const COLORS = ['#201e1d', '#06aeef', '#4fc6f3', '#0072a0', '#c6ebfb'];
const LIFE_MS = 1100;

/**
 * One second of square confetti bursting from `origin` (or the middle of the screen), on a
 * throwaway canvas above everything. Nothing happens without motion.
 */
export function burstConfetti(origin?: Element | null) {
  if (!motionAllowed() || typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;inset:0;width:${w}px;height:${h}px;pointer-events:none;z-index:60`;
  document.body.appendChild(canvas);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const box = origin?.getBoundingClientRect();
  const ox = box ? box.left + box.width / 2 : w / 2;
  const oy = box ? box.top + box.height / 2 : h / 2;
  const spread = box ? Math.min(box.width, 320) : 200;
  const bits = Array.from({ length: 64 }, () => ({
    x: ox + (Math.random() - 0.5) * spread,
    y: oy,
    vx: (Math.random() - 0.5) * 8,
    vy: -(4 + Math.random() * 8),
    size: 5 + Math.random() * 6,
    angle: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.3,
    color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
  }));
  const t0 = performance.now();
  const frame = (t: number) => {
    const k = (t - t0) / LIFE_MS;
    ctx.clearRect(0, 0, w, h);
    if (k >= 1) {
      canvas.remove();
      return;
    }
    ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
    for (const b of bits) {
      b.vy += 0.34;
      b.x += b.vx;
      b.y += b.vy;
      b.angle += b.spin;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.size / 2, -b.size / 2, b.size, b.size);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Confetti (if Celebrations is on for this phone) plus the success sound and haptic. */
export function useCelebrate() {
  const { prefs } = useFeedbackPrefs();
  const feedback = useFeedback();
  return useCallback(
    (origin?: Element | null) => {
      if (prefs.celebrations) burstConfetti(origin);
      feedback('success');
    },
    [prefs.celebrations, feedback],
  );
}
