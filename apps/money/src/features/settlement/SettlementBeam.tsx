import { inr } from '@atp/core';
import { cn } from '@atp/ui';
import { beamPositions, beamTilt, type BeamPartner } from './beamLayout';

const W = 320;
const CX = W / 2;
const BEAM_Y = 58;
const REACH = 120;

const initialsOf = (name: string) =>
  name
    .replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** Who owes whom, as a balance beam: level when everyone is even (D-059). */
export function SettlementBeam({
  partners,
  toMovePaise,
}: {
  partners: BeamPartner[];
  toMovePaise: number;
}) {
  const tilt = beamTilt(toMovePaise);
  const placed = beamPositions(partners);
  const even = tilt === 0;
  return (
    <figure className="m-0 flex flex-col gap-1 border-2 border-ink bg-white px-3 pt-2 pb-3">
      <svg
        viewBox={`0 0 ${W} 112`}
        role="img"
        aria-label={
          even
            ? 'Everyone is even'
            : `${inr(toMovePaise)} to move between partners; owing partners on the right`
        }
        className="h-auto w-full max-w-[440px] self-center"
      >
        <polygon points={`${CX - 14},96 ${CX + 14},96 ${CX},${BEAM_Y + 6}`} className="fill-ink" />
        <rect x={CX - 60} y={96} width={120} height={4} className="fill-ink" />
        <g
          style={{
            transform: `rotate(${tilt}deg)`,
            transformOrigin: `${CX}px ${BEAM_Y}px`,
            transition: 'transform var(--dur-slow) var(--ease-snap)',
          }}
        >
          <rect
            x={CX - REACH - 16}
            y={BEAM_Y - 3}
            width={(REACH + 16) * 2}
            height={6}
            className="fill-ink"
          />
          {placed.map((p, i) => {
            // Partners at the same spot stack upwards.
            const stack = placed.slice(0, i).filter((q) => Math.abs(q.at - p.at) < 0.12).length;
            const x = CX + p.at * REACH - 13;
            const y = BEAM_Y - 3 - 26 * (stack + 1);
            const tone =
              p.balancePaise > 0
                ? 'fill-danger-bg'
                : p.balancePaise < 0
                  ? 'fill-accent'
                  : 'fill-white';
            return (
              <g key={p.name}>
                <title>{`${p.name}: ${p.balancePaise > 0 ? 'owes' : p.balancePaise < 0 ? 'is owed' : 'even'} ${inr(Math.abs(p.balancePaise))}`}</title>
                <rect
                  x={x}
                  y={y}
                  width={26}
                  height={26}
                  className={cn(tone, 'stroke-ink')}
                  strokeWidth={2}
                />
                <text
                  x={x + 13}
                  y={y + 17}
                  textAnchor="middle"
                  className="fill-ink text-[11px] font-extrabold"
                >
                  {initialsOf(p.name)}
                </text>
              </g>
            );
          })}
        </g>
        <text x={8} y={110} className="fill-neutral-700 text-[10px] font-semibold uppercase">
          Is owed
        </text>
        <text
          x={W - 8}
          y={110}
          textAnchor="end"
          className="fill-neutral-700 text-[10px] font-semibold uppercase"
        >
          Owes
        </text>
      </svg>
      <figcaption className="text-center text-xs text-neutral-700">
        {even ? (
          <span className="inline-block animate-stamp border-2 border-ink px-2 py-0.5 text-[11px] font-extrabold tracking-[.08em] text-ink uppercase motion-reduce:animate-none">
            Even
          </span>
        ) : (
          <>
            <b className="text-ink tabular">{inr(toMovePaise)}</b> to move. The beam levels out when
            everyone is settled.
          </>
        )}
      </figcaption>
    </figure>
  );
}
