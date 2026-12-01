import { Check } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { cn } from './cn';
import { useMotionOK } from './feedback/prefs';

/**
 * A row of squares, one per step (planned sessions, recurring items). Done squares are filled with
 * a check and stamp in as they are reached; the next one is dashed (D-059).
 */
export function Ladder({
  total,
  done,
  label,
  titles,
  className,
}: {
  total: number;
  done: number;
  /** Accessible summary, e.g. "6 of 12 sessions done". */
  label: string;
  /** Optional per-square tooltip, e.g. the recurring item's name. */
  titles?: string[];
  className?: string;
}) {
  const motionOK = useMotionOK();
  const n = Math.max(0, Math.min(total, 60));
  return (
    <div
      role="img"
      aria-label={label}
      className={cn('grid gap-1', className)}
      style={{ gridTemplateColumns: `repeat(${Math.min(n, 12)}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: n }, (_, i) => {
        const isDone = i < done;
        const isNext = i === done;
        return (
          <span
            key={i}
            title={titles?.[i]}
            className={cn(
              'relative grid h-7 place-items-center overflow-hidden border-2 text-[11px] font-bold tabular',
              isDone
                ? 'border-ink bg-white text-ink'
                : isNext
                  ? 'border-dashed border-ink bg-white text-ink'
                  : 'border-neutral-400 bg-white text-neutral-600',
            )}
          >
            {!isDone && i + 1}
            {motionOK ? (
              <AnimatePresence initial={false}>
                {isDone && (
                  <m.span
                    key="done"
                    className="absolute inset-0 grid place-items-center bg-accent"
                    initial={{ scale: 1.6, rotate: -8, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                  >
                    <Check aria-hidden size={13} strokeWidth={3} />
                  </m.span>
                )}
              </AnimatePresence>
            ) : (
              isDone && (
                <span className="absolute inset-0 grid place-items-center bg-accent">
                  <Check aria-hidden size={13} strokeWidth={3} />
                </span>
              )
            )}
          </span>
        );
      })}
    </div>
  );
}
