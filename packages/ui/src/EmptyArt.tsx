import type { ReactNode } from 'react';

/*
 * Ink-line drawings for empty states (D-059): 2px strokes, square corners, one cyan accent.
 * 64×64, drawn with basic shapes so they stay crisp and tiny.
 */

export type EmptyArtKind =
  'calendar' | 'inbox' | 'people' | 'notes' | 'payments' | 'search' | 'even' | 'log';

const ink = { fill: 'none', stroke: 'currentColor', strokeWidth: 2 } as const;

const ART: Record<EmptyArtKind, ReactNode> = {
  calendar: (
    <>
      <rect x="10" y="14" width="44" height="40" className="fill-white" {...ink} />
      <rect
        x="10"
        y="14"
        width="44"
        height="10"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
      <line x1="22" y1="8" x2="22" y2="18" {...ink} />
      <line x1="42" y1="8" x2="42" y2="18" {...ink} />
      <polyline points="22,39 29,46 43,32" {...ink} strokeWidth={3} />
    </>
  ),
  inbox: (
    <>
      <polyline points="8,36 16,14 48,14 56,36" {...ink} />
      <rect x="8" y="36" width="48" height="16" className="fill-white" {...ink} />
      <rect
        x="24"
        y="36"
        width="16"
        height="6"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
    </>
  ),
  people: (
    <>
      <rect
        x="14"
        y="12"
        width="14"
        height="14"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
      <rect x="8" y="30" width="26" height="22" className="fill-white" {...ink} />
      <rect x="38" y="18" width="12" height="12" className="fill-white" {...ink} />
      <rect x="33" y="34" width="22" height="18" className="fill-white" {...ink} />
    </>
  ),
  notes: (
    <>
      <rect x="14" y="10" width="36" height="46" className="fill-white" {...ink} />
      <rect
        x="24"
        y="6"
        width="16"
        height="8"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
      <line x1="21" y1="26" x2="43" y2="26" {...ink} />
      <line x1="21" y1="34" x2="43" y2="34" {...ink} />
      <line x1="21" y1="42" x2="35" y2="42" {...ink} />
    </>
  ),
  payments: (
    <>
      <rect x="8" y="20" width="40" height="26" className="fill-white" {...ink} />
      <rect
        x="16"
        y="28"
        width="40"
        height="26"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
      <line x1="16" y1="36" x2="56" y2="36" {...ink} />
    </>
  ),
  search: (
    <>
      <rect x="10" y="10" width="30" height="30" className="fill-white" {...ink} />
      <rect
        x="18"
        y="18"
        width="14"
        height="14"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
      <line x1="40" y1="40" x2="54" y2="54" {...ink} strokeWidth={4} />
    </>
  ),
  even: (
    <>
      <line x1="8" y1="30" x2="56" y2="30" {...ink} strokeWidth={3} />
      <polygon points="26,54 38,54 32,32" className="fill-white" {...ink} />
      <rect
        x="10"
        y="18"
        width="12"
        height="12"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
      <rect
        x="42"
        y="18"
        width="12"
        height="12"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
    </>
  ),
  log: (
    <>
      <rect x="10" y="10" width="44" height="44" className="fill-white" {...ink} />
      <line x1="18" y1="22" x2="30" y2="22" {...ink} />
      <line x1="18" y1="32" x2="26" y2="32" {...ink} />
      <rect
        x="32"
        y="28"
        width="16"
        height="16"
        className="fill-accent"
        stroke="currentColor"
        strokeWidth={2}
      />
      <polyline points="40,32 40,36 44,38" {...ink} />
    </>
  ),
};

export function EmptyArt({ kind, size = 64 }: { kind: EmptyArtKind; size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="flex-none text-ink"
      shapeRendering="crispEdges"
    >
      {ART[kind]}
    </svg>
  );
}
