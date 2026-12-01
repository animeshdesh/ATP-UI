import type { ReactNode } from 'react';
import { cn } from './cn';

/** A labelled on/off row: square track, ink knob (settings such as sounds and haptics). */
export function Switch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-14 w-full items-center gap-3 border-0 border-b border-rule bg-transparent px-0 py-2.5 text-left text-ink last:border-b-0"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{label}</span>
        {hint && <span className="block text-xs text-neutral-700">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={cn(
          'relative h-7 w-12 flex-none border-2 border-ink transition-colors duration-(--dur-fast)',
          checked ? 'bg-accent' : 'bg-white',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-5 bg-ink transition-transform duration-(--dur-fast) ease-(--ease-snap)',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </span>
    </button>
  );
}
