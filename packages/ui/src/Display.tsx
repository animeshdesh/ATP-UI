import type { CSSProperties, ReactNode } from 'react';
import { cn } from './cn';
import { EmptyArt, type EmptyArtKind } from './EmptyArt';
import { Sparkline } from './Sparkline';
import { useMotionOK } from './feedback/prefs';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * A figure whose digits roll to a new value (D-059). Each digit is a column of 0–9 kept by its
 * place from the right, so a change slides only the digits that moved. Without motion (reduced
 * motion, jsdom) it is plain text; screen readers always get the plain value.
 */
export function Rolling({ value, className }: { value: string; className?: string }) {
  const motionOK = useMotionOK();
  if (!motionOK) return <span className={className}>{value}</span>;
  const chars = Array.from(value);
  return (
    <span className={cn('relative inline-flex', className)}>
      <span className="sr-only">{value}</span>
      <span aria-hidden className="inline-flex leading-none">
        {chars.map((ch, i) => {
          const place = chars.length - 1 - i;
          if (!/\d/.test(ch))
            return (
              <span key={`c${place}${ch}`} className="inline-block h-[1em]">
                {ch}
              </span>
            );
          const style: CSSProperties = {
            transform: `translateY(-${ch}em)`,
            transitionDelay: `${place * 20}ms`,
          };
          return (
            <span key={`d${place}`} className="inline-block h-[1em] overflow-hidden">
              <span
                className="block transition-transform duration-(--dur-slow) ease-(--ease-glide)"
                style={style}
              >
                {DIGITS.map((d) => (
                  <span key={d} className="block h-[1em]">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

/** Ink-bordered white box. */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col border-2 border-ink bg-white', className)}>{children}</div>
  );
}

/** Section title row: 18px heading, optional right slot, 2px divider below. */
export function SectionHeader({ title, aside }: { title: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3 border-b-2 border-divider pb-2">
      <h4 className="text-lg">{title}</h4>
      {aside && <div className="text-xs text-neutral-700">{aside}</div>}
    </div>
  );
}

/** Grid of stat cells separated by 2px ink rules. */
export function StatGrid({ cols, children }: { cols?: 3; children: ReactNode }) {
  return (
    <div
      className={cn(
        'grid gap-0.5 border-2 border-ink bg-ink',
        cols === 3 ? 'grid-cols-3' : 'grid-cols-[repeat(auto-fit,minmax(150px,1fr))]',
      )}
    >
      {children}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  income,
  danger,
  size = 'md',
  trend,
  trendLabel,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  income?: boolean;
  danger?: boolean;
  size?: 'sm' | 'md';
  /** Daily values for a sparkline under the figure (D-062). */
  trend?: number[];
  trendLabel?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 bg-white',
        size === 'md' ? 'min-h-24 px-4 py-3.5' : 'px-3 py-2.5',
      )}
    >
      <div className="kicker">{label}</div>
      <div
        className={cn(
          'font-extrabold tracking-tight tabular',
          size === 'md' ? 'text-[22px] lg:text-[28px]' : 'text-lg',
          income && 'text-accent-700',
          danger && 'text-danger-fg',
        )}
      >
        {typeof value === 'string' || typeof value === 'number' ? (
          <Rolling value={String(value)} />
        ) : (
          value
        )}
      </div>
      {trend && trend.length > 1 && (
        <Sparkline values={trend} label={trendLabel ?? `${label} per day`} />
      )}
      {sub && <div className="mt-auto text-xs text-neutral-700">{sub}</div>}
    </div>
  );
}

export type Tone = 'accent' | 'neutral' | 'danger' | 'warn' | 'solid';

const tones: Record<Tone, string> = {
  accent: 'bg-accent-100 text-accent-800',
  neutral: 'bg-neutral-200 text-neutral-800',
  danger: 'bg-danger-bg text-danger-fg',
  warn: 'bg-warn-bg text-warn-fg',
  solid: 'bg-accent text-ink',
};

export function Tag({
  tone,
  className,
  children,
}: {
  tone: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-[7px] py-0.5 text-[11px] font-semibold',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Square avatar: the person's photo when there is one, otherwise their initials. */
export function Avatar({
  initials,
  filled = true,
  size = 40,
  src,
  alt = '',
}: {
  initials: string;
  filled?: boolean;
  size?: 34 | 36 | 40 | 56 | 96;
  /** Profile photo (L22); falls back to initials when missing. */
  src?: string | null;
  alt?: string;
}) {
  const text = size >= 56 ? (size >= 96 ? 'text-[32px]' : 'text-xl') : 'text-[13px]';
  if (src)
    return (
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="flex-none border-2 border-ink bg-white object-cover"
      />
    );
  return (
    <div
      aria-hidden
      style={{ width: size, height: size }}
      className={cn(
        'grid flex-none place-items-center font-extrabold',
        text,
        filled ? 'bg-accent' : 'border-2 border-ink bg-white',
      )}
    >
      {initials}
    </div>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="m-0 text-xs text-neutral-700">{children}</p>;
}

/** Empty list message, with an ink drawing when `art` is given (D-059). */
export function EmptyState({ children, art }: { children: ReactNode; art?: EmptyArtKind }) {
  if (!art) return <div className="py-7 text-sm text-neutral-700">{children}</div>;
  return (
    <div className="flex flex-col items-center gap-2.5 py-7 text-center text-sm text-neutral-700">
      <EmptyArt kind={art} />
      <div>{children}</div>
    </div>
  );
}

const LINE_WIDTHS = [
  ['62%', '38%'],
  ['48%', '30%'],
  ['56%', '34%'],
  ['66%', '44%'],
];

/**
 * Loading placeholder. `rows` draws the outline of list rows (date, two lines, amount) pulsing one
 * after another, so the list doesn't jump when data arrives.
 */
export function Loading({
  label = 'Loading',
  variant = 'blocks',
  rows = 4,
}: {
  label?: string;
  variant?: 'blocks' | 'rows';
  rows?: number;
}) {
  if (variant === 'rows')
    return (
      <div role="status" aria-label={label} className="flex flex-col">
        {Array.from({ length: rows }, (_, i) => {
          const [a, b] = LINE_WIDTHS[i % LINE_WIDTHS.length]!;
          return (
            <div
              key={i}
              className="grid animate-pulse grid-cols-[40px_minmax(0,1fr)_64px] items-center gap-3 border-b border-rule py-3"
              style={{ animationDelay: `${i * 160}ms` }}
            >
              <div className="h-9 w-7 bg-neutral-200" />
              <div className="flex flex-col gap-1.5">
                <div className="h-3 bg-neutral-200" style={{ width: a }} />
                <div className="h-2.5 bg-neutral-200" style={{ width: b }} />
              </div>
              <div className="h-3 bg-neutral-200" />
            </div>
          );
        })}
      </div>
    );
  return (
    <div role="status" className="flex flex-col gap-3 py-2" aria-label={label}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-12 animate-pulse bg-white/70" />
      ))}
    </div>
  );
}
