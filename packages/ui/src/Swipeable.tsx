import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import type { LucideIcon } from 'lucide-react';
import { animate, m, useMotionValue, useMotionValueEvent, type PanInfo } from 'motion/react';
import { cn } from './cn';
import { useFeedback } from './feedback/context';
import { useMotionOK } from './feedback/prefs';
import { revealOpens, swipeOutcome } from './swipe';

/*
 * Swipe shortcuts (D-059). Every swipe repeats an action that also has a button, so swiping is off
 * without motion (reduced motion, jsdom) and the markup stays as it was.
 */

const ACTION_W = 76;
const SPRING = { type: 'spring', stiffness: 520, damping: 42 } as const;

/** Clicks right after a drag belong to the drag, not to the row underneath. */
function useDragClickGuard() {
  const dragged = useRef(false);
  return {
    onPointerDownCapture: () => {
      dragged.current = false;
    },
    onDragStart: () => {
      dragged.current = true;
    },
    onClickCapture: (e: MouseEvent) => {
      if (dragged.current) {
        e.preventDefault();
        e.stopPropagation();
        dragged.current = false;
      }
    },
  };
}

/** One open row at a time: opening a row tells the others to close. */
const OPEN_EVENT = 'atp:swipe-open';

export interface SwipeAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  tone?: 'accent' | 'plain';
}

/** Drag left to reveal row actions (e.g. Edit, Repeat today); tap the row or swipe back to close. */
export function SwipeReveal({
  actions,
  children,
  className,
}: {
  actions: SwipeAction[];
  children: ReactNode;
  className?: string;
}) {
  const motionOK = useMotionOK();
  const x = useMotionValue(0);
  const [revealed, setRevealed] = useState(false);
  const [open, setOpen] = useState(false);
  const guard = useDragClickGuard();
  const width = actions.length * ACTION_W;

  const id = useId();
  const settle = useCallback(
    (toOpen: boolean) => {
      setOpen(toOpen);
      if (toOpen) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
      void animate(x, toOpen ? -width : 0, SPRING).then(() => {
        if (!toOpen) setRevealed(false);
      });
    },
    [id, width, x],
  );
  const close = useCallback(() => settle(false), [settle]);
  useEffect(() => {
    if (!open) return;
    const other = (e: Event) => (e as CustomEvent<string>).detail !== id && close();
    window.addEventListener(OPEN_EVENT, other);
    return () => window.removeEventListener(OPEN_EVENT, other);
  }, [open, id, close]);

  if (!motionOK || !actions.length)
    return className ? <div className={className}>{children}</div> : <>{children}</>;
  return (
    <div className={cn('relative overflow-hidden', className)}>
      {revealed && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width }}>
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              tabIndex={open ? 0 : -1}
              onClick={() => {
                close();
                a.onClick();
              }}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-1 border-0 border-l-2 border-ink px-1 text-xs font-bold text-ink',
                a.tone === 'accent' ? 'bg-accent' : 'bg-white',
              )}
            >
              <a.icon aria-hidden size={17} />
              {a.label}
            </button>
          ))}
        </div>
      )}
      <m.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: -width, right: 0 }}
        dragElastic={0.08}
        dragMomentum={false}
        style={{ x, touchAction: 'pan-y' }}
        className="relative bg-canvas"
        onPointerDownCapture={guard.onPointerDownCapture}
        onClickCapture={(e) => {
          guard.onClickCapture(e);
          if (open && !e.defaultPrevented) {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
        onDragStart={() => {
          guard.onDragStart();
          setRevealed(true);
        }}
        onDragEnd={(_, info: PanInfo) => settle(revealOpens(x.get(), info.velocity.x, width))}
      >
        {children}
      </m.div>
    </div>
  );
}

export interface SwipeSide {
  label: string;
  icon: LucideIcon;
  tone: 'ink' | 'danger';
  onCommit: () => void;
}

/**
 * Drag right or left past 40% to commit (e.g. Mark done / No-show); the card springs back and the
 * phone ticks when the threshold is crossed.
 */
export function SwipeCommit({
  left,
  right,
  children,
  className,
}: {
  left?: SwipeSide;
  right?: SwipeSide;
  children: ReactNode;
  className?: string;
}) {
  const motionOK = useMotionOK();
  const feedback = useFeedback();
  const box = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const [dir, setDir] = useState<'left' | 'right' | null>(null);
  const [armed, setArmed] = useState(false);
  const guard = useDragClickGuard();

  useMotionValueEvent(x, 'change', (v) => {
    const next = v > 0 ? 'right' : v < 0 ? 'left' : null;
    if (next !== dir) setDir(next);
    const w = box.current?.offsetWidth ?? 1;
    const isArmed = Math.abs(v) > w * 0.4 && !!(v > 0 ? right : left);
    if (isArmed !== armed) {
      setArmed(isArmed);
      if (isArmed) feedback('tap');
    }
  });

  if (!motionOK || (!left && !right))
    return className ? <div className={className}>{children}</div> : <>{children}</>;
  const side = dir === 'right' ? right : dir === 'left' ? left : undefined;
  return (
    <div ref={box} className={cn('relative overflow-hidden', className)}>
      {side && (
        <div
          aria-hidden
          className={cn(
            'absolute inset-0 flex items-center px-4 text-sm font-bold text-white',
            side.tone === 'danger' ? 'bg-danger-fg' : 'bg-ink',
            dir === 'right' ? 'justify-start' : 'justify-end',
          )}
        >
          <span
            className={cn(
              'flex items-center gap-1.5 transition-transform duration-(--dur-fast) ease-(--ease-snap)',
              armed && 'scale-110 font-extrabold',
            )}
          >
            <side.icon aria-hidden size={17} />
            {side.label}
          </span>
        </div>
      )}
      <m.div
        drag="x"
        dragDirectionLock
        dragSnapToOrigin
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: left ? 1 : 0.06, right: right ? 1 : 0.06 }}
        style={{ x, touchAction: 'pan-y' }}
        className="relative"
        onPointerDownCapture={guard.onPointerDownCapture}
        onClickCapture={guard.onClickCapture}
        onDragStart={guard.onDragStart}
        onDragEnd={(_, info: PanInfo) => {
          const outcome = swipeOutcome(
            info.offset.x,
            info.velocity.x,
            box.current?.offsetWidth ?? 1,
          );
          setArmed(false);
          if (outcome === 'right') right?.onCommit();
          if (outcome === 'left') left?.onCommit();
        }}
      >
        {children}
      </m.div>
    </div>
  );
}
