import { cn } from './cn';

/**
 * Tiny trend line for a stat tile (D-062): area fill, faint baseline, emphasised last point.
 * Drawn to one scale from 0 to the highest value; nothing below two points.
 */
export function Sparkline({
  values,
  label,
  className,
  tone = 'accent',
}: {
  values: number[];
  /** Accessible summary, e.g. "Income per day, last 14 days". */
  label: string;
  className?: string;
  tone?: 'accent' | 'ink';
}) {
  if (values.length < 2) return null;
  const W = 120;
  const H = 28;
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - 2 - ((v - min) / span) * (H - 4);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const zero = y(0);
  const last = values.at(-1)!;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
      className={cn('h-7 w-full overflow-visible', className)}
    >
      <line x1={0} x2={W} y1={zero} y2={zero} className="stroke-rule" strokeWidth={1} />
      <polygon
        points={`0,${zero} ${points} ${W},${zero}`}
        className={tone === 'accent' ? 'fill-accent-100' : 'fill-neutral-200'}
      />
      <polyline
        points={points}
        fill="none"
        className={tone === 'accent' ? 'stroke-accent-700' : 'stroke-ink'}
        strokeWidth={1.75}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={W - 3}
        y={y(last) - 3}
        width={6}
        height={6}
        className={tone === 'accent' ? 'fill-accent-700' : 'fill-ink'}
      />
    </svg>
  );
}
