import { useState } from 'react';
import { ArrowDown, ChevronLeft } from 'lucide-react';
import { Link } from 'react-router';
import { Avatar, Loading, Segmented, Sparkline, cn } from '@atp/ui';
import type { TeamComparison } from '../types';
import { inr } from '../lib/money';
import { STATS_PERIODS, periodRange, useTeamComparison, type StatsPeriod } from './queries';

type Row = TeamComparison['members'][number];
type Metric = 'visits' | 'noShowRate' | 'plans' | 'patients' | 'revenue' | 'notes' | 'sameDay';

const rate = (a: number, b: number) => (b ? a / b : null);
const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);

const METRICS: Array<{
  key: Metric;
  label: string;
  value: (r: Row) => number | null;
  show: (r: Row) => string;
  /** Lower is better (no-shows). */
  low?: boolean;
}> = [
  {
    key: 'visits',
    label: 'Visits',
    value: (r) => r.totals.completed,
    show: (r) => String(r.totals.completed),
  },
  {
    key: 'noShowRate',
    label: 'No-shows',
    value: (r) => rate(r.totals.noShows, r.totals.appointments),
    show: (r) => `${r.totals.noShows} · ${pct(rate(r.totals.noShows, r.totals.appointments))}`,
    low: true,
  },
  {
    key: 'plans',
    label: 'Plans done',
    value: (r) => r.totals.plansDone,
    show: (r) => String(r.totals.plansDone),
  },
  {
    key: 'patients',
    label: 'Patients',
    value: (r) => r.totals.patients,
    show: (r) => String(r.totals.patients),
  },
  {
    key: 'revenue',
    label: 'Visit fees',
    value: (r) => r.totals.revenuePaise,
    show: (r) => (r.totals.revenuePaise === null ? '–' : inr(r.totals.revenuePaise)),
  },
  {
    key: 'notes',
    label: 'Notes',
    value: (r) => rate(r.totals.withNote, r.totals.completed),
    show: (r) => pct(rate(r.totals.withNote, r.totals.completed)),
  },
  {
    key: 'sameDay',
    label: 'Closed same day',
    value: (r) => rate(r.totals.closedSameDay, r.totals.appointments),
    show: (r) => pct(rate(r.totals.closedSameDay, r.totals.appointments)),
  },
];

/** `/team/compare`: everyone side by side, Owners only (team.stats.view, D-061). */
export function ComparePage() {
  // 30 days by default: early in a month "This month" is too short for a trend.
  const [period, setPeriod] = useState<StatsPeriod>('30d');
  const [sort, setSort] = useState<Metric>('visits');
  const range = periodRange(period);
  const { data, isPending, error } = useTeamComparison(range);
  const metric = METRICS.find((m) => m.key === sort)!;
  // People with visits first; then by the chosen figure (missing figures last).
  const rows = [...(data?.members ?? [])]
    .filter((r) => r.totals.appointments > 0 || r.totals.completed > 0)
    .sort((a, b) => {
      const va = metric.value(a);
      const vb = metric.value(b);
      if (va === null) return 1;
      if (vb === null) return -1;
      return metric.low ? va - vb : vb - va;
    });

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/team"
        className="-my-3 flex items-center gap-1 self-start py-3 text-sm font-semibold no-underline lg:my-0 lg:py-0"
      >
        <ChevronLeft aria-hidden size={16} />
        Team
      </Link>
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented label="Period" options={STATS_PERIODS} value={period} onChange={setPeriod} />
        <span className="text-xs text-neutral-700">
          Visible to Owners only. Everyone sees their own figures on their profile.
        </span>
      </div>
      {isPending ? (
        <Loading variant="rows" label="Loading comparison" />
      ) : error ? (
        <p className="m-0 text-sm text-danger-fg">{error.message}</p>
      ) : !rows.length ? (
        <p className="m-0 text-sm text-neutral-700">No visits in this period.</p>
      ) : (
        <div className="overflow-x-auto border-2 border-ink bg-white">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-ink bg-neutral-100 text-left">
                <th className="px-3 py-2.5 kicker">Therapist</th>
                <th className="px-3 py-2.5 kicker">Visits per day</th>
                {METRICS.map((m) => (
                  <th
                    key={m.key}
                    aria-sort={sort === m.key ? (m.low ? 'ascending' : 'descending') : 'none'}
                    className="px-1 py-1 text-right"
                  >
                    <button
                      type="button"
                      onClick={() => setSort(m.key)}
                      className={cn(
                        'inline-flex min-h-10 items-center gap-1 border-0 bg-transparent px-2 kicker',
                        sort === m.key && 'text-ink',
                      )}
                    >
                      {m.label}
                      {sort === m.key && <ArrowDown aria-hidden size={12} />}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.memberId} className="border-b border-rule last:border-b-0">
                  <td className="px-3 py-2.5">
                    <Link
                      to={`/team/${r.memberId}`}
                      className="flex items-center gap-2.5 font-bold text-ink no-underline hover:text-accent-800"
                    >
                      <span className="w-4 text-right text-xs text-neutral-600 tabular">
                        {i + 1}
                      </span>
                      <Avatar initials={r.initials} src={r.photoUrl} size={34} />
                      {r.name}
                    </Link>
                  </td>
                  <td className="w-[140px] px-3 py-2.5">
                    {r.dailyCompleted.length > 1 ? (
                      <Sparkline values={r.dailyCompleted} label={`${r.name}: visits per day`} />
                    ) : (
                      <span className="text-xs text-neutral-600">–</span>
                    )}
                  </td>
                  {METRICS.map((m) => (
                    <td
                      key={m.key}
                      className={cn(
                        'px-3 py-2.5 text-right tabular',
                        sort === m.key && 'bg-accent-100 font-extrabold',
                      )}
                    >
                      {m.show(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
