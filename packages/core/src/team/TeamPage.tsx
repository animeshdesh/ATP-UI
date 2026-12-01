import { BarChart3, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Avatar, EmptyState, Loading, Tag, motionAllowed } from '@atp/ui';
import { useSession } from '../session';
import { useTeam } from './queries';

/** `/team`: everyone in the clinic, each opening their profile (D-060). */
export function TeamPage() {
  const { data, isPending, isError } = useTeam();
  const { can, session } = useSession();
  const smooth = motionAllowed();
  return (
    <div className="flex flex-col gap-4">
      {can('team.stats.view', 'all') && (
        <Link
          to="/team/compare"
          className="flex min-h-12 items-center gap-2.5 self-start border-2 border-ink bg-white px-4 text-sm font-bold text-ink no-underline hover:bg-accent-100 hover:text-ink"
        >
          <BarChart3 aria-hidden size={17} />
          Compare everyone
        </Link>
      )}
      {isPending ? (
        <Loading variant="rows" label="Loading team" />
      ) : isError ? (
        <p className="m-0 text-sm text-danger-fg">Could not load the team.</p>
      ) : !data.length ? (
        <EmptyState art="people">No one here yet.</EmptyState>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((m) => (
            <li key={m.memberId}>
              <Link
                to={`/team/${m.memberId}`}
                viewTransition={smooth}
                aria-label={`${m.name}${m.memberId === session?.memberId ? ' (you)' : ''}`}
                className="flex h-full items-center gap-3 border-2 border-ink bg-white p-3 text-ink no-underline hover:bg-accent-100 hover:text-ink"
              >
                <span style={{ viewTransitionName: `team-avatar-${m.memberId}` }}>
                  <Avatar initials={m.initials} src={m.photoUrl} size={56} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-[15px] font-bold">
                    {m.name}
                    {m.memberId === session?.memberId && (
                      <span className="font-normal text-neutral-700"> (you)</span>
                    )}
                  </span>
                  <span className="truncate text-xs text-neutral-700">
                    {m.designation ?? m.roles.map((r) => r.name).join(', ')}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {m.isPartner && <Tag tone="solid">Partner</Tag>}
                    {m.branches.map((b) => (
                      <Tag key={b.id} tone="accent">
                        {b.name}
                      </Tag>
                    ))}
                  </span>
                </span>
                <ChevronRight aria-hidden size={18} className="flex-none text-neutral-600" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
