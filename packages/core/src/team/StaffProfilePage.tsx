import { useEffect, useState, type ReactNode } from 'react';
import { Award, ChevronLeft, Lock, Mail, Phone } from 'lucide-react';
import { Link, useParams } from 'react-router';
import {
  Avatar,
  Ladder,
  Loading,
  Rolling,
  SectionHeader,
  Segmented,
  Stat,
  Tag,
  cn,
  motionAllowed,
  useCelebrate,
} from '@atp/ui';
import type { Badge, MemberStats, TeamProfile } from '../types';
import { useSession } from '../session';
import { inr } from '../lib/money';
import { monthYear, shortWeekday } from '../lib/dates';
import {
  STATS_PERIODS,
  periodRange,
  useMemberStats,
  useTeamMember,
  type StatsPeriod,
} from './queries';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** `/team/:memberId`: a colleague's profile; stats for yourself and Owners (D-060, D-061). */
export function StaffProfilePage() {
  const { memberId = '' } = useParams();
  const { data: p, isPending, error } = useTeamMember(memberId);
  const { session } = useSession();
  const self = session?.memberId === memberId;

  if (isPending) return <Loading label="Loading profile" />;
  if (error || !p)
    return (
      <div className="flex flex-col items-start gap-3">
        <div className="text-sm text-neutral-700">{error?.message ?? 'Profile not found.'}</div>
        <Link to="/team">Team</Link>
      </div>
    );

  const branchName = (id: string) => p.branches.find((b) => b.id === id)?.name ?? 'Branch';
  const hasAbout =
    !!p.bio || p.qualifications.length + p.specialisations.length + p.languages.length > 0;

  return (
    <div className="flex flex-col gap-5 lg:max-w-[880px]">
      <Link
        to="/team"
        viewTransition={motionAllowed()}
        className="-my-3 flex items-center gap-1 self-start py-3 text-sm font-semibold no-underline lg:my-0 lg:py-0"
      >
        <ChevronLeft aria-hidden size={16} />
        Team
      </Link>

      <section
        aria-label="Profile"
        className="flex flex-col gap-4 border-2 border-ink bg-white p-4 sm:flex-row sm:items-center"
      >
        <span className="self-start" style={{ viewTransitionName: `team-avatar-${p.memberId}` }}>
          <Avatar initials={p.initials} src={p.photoUrl} size={96} alt={p.name} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="text-[26px] lg:text-[28px]">{p.name}</h2>
          {(p.designation || p.registrationNo) && (
            <div className="text-sm text-neutral-800">
              {[p.designation, p.registrationNo && `Reg. no. ${p.registrationNo}`]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {p.isPartner && <Tag tone="solid">Partner</Tag>}
            {p.roles.map((r) => (
              <Tag key={r.id} tone="neutral">
                {r.name}
              </Tag>
            ))}
            {p.branches.map((b) => (
              <Tag key={b.id} tone="accent">
                {b.name}
              </Tag>
            ))}
          </div>
          <div className="text-xs text-neutral-700">
            With the clinic since {monthYear(p.joinedAt.slice(0, 10))}
          </div>
        </div>
        {self && (
          <Link
            to="/account"
            className="flex min-h-11 items-center justify-center self-start border-2 border-ink px-4 text-sm font-semibold text-ink no-underline hover:bg-accent-100 hover:text-ink"
          >
            Edit profile
          </Link>
        )}
      </section>

      {hasAbout ? (
        <section aria-label="About" className="flex flex-col gap-3">
          <SectionHeader title="About" />
          {p.bio && <p className="m-0 max-w-[62ch] text-[15px]">{p.bio}</p>}
          <dl className="m-0 grid gap-2.5 sm:grid-cols-[160px_minmax(0,1fr)]">
            <Chips label="Qualifications" items={p.qualifications} />
            <Chips label="Specialisations" items={p.specialisations} tone="accent" />
            {p.languages.length > 0 && (
              <>
                <dt className="pt-1 kicker">Languages</dt>
                <dd className="m-0 text-sm">{p.languages.join(', ')}</dd>
              </>
            )}
          </dl>
        </section>
      ) : (
        self && (
          <p className="m-0 text-sm text-neutral-700">
            Add a short bio, qualifications and specialisations in{' '}
            <Link to="/account">My profile</Link> so colleagues know who to send which patient.
          </p>
        )
      )}

      {p.hours.length > 0 && (
        <section aria-label="Working hours" className="flex flex-col gap-2">
          <SectionHeader title="Working hours" />
          <div className="flex flex-col border-2 border-ink bg-white">
            {WEEKDAYS.map((d, i) => {
              const rows = p.hours.filter((h) => h.weekday === i);
              return (
                <div
                  key={d}
                  className="grid grid-cols-[48px_minmax(0,1fr)] gap-2 border-b border-rule px-3 py-2 text-sm last:border-b-0"
                >
                  <span className="font-bold">{d}</span>
                  <span className={cn(!rows.length && 'text-neutral-600')}>
                    {rows.length
                      ? rows
                          .map(
                            (h) =>
                              `${h.start}–${h.end} ${branchName(h.branchId)}${h.visitType === 'home' ? ' · home visits' : ''}`,
                          )
                          .join(' · ')
                      : 'Off'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {p.contact && (p.contact.phone || p.contact.email) && (
        <section aria-label="Contact" className="flex flex-wrap gap-2">
          {p.contact.phone && (
            <a
              href={`tel:${p.contact.phone}`}
              className="flex min-h-11 items-center gap-2 border-2 border-ink bg-white px-3 text-sm font-semibold text-ink no-underline hover:bg-accent-100 hover:text-ink"
            >
              <Phone aria-hidden size={15} />
              {p.contact.phone}
            </a>
          )}
          {p.contact.email && (
            <a
              href={`mailto:${p.contact.email}`}
              className="flex min-h-11 items-center gap-2 border-2 border-ink bg-white px-3 text-sm font-semibold text-ink no-underline hover:bg-accent-100 hover:text-ink"
            >
              <Mail aria-hidden size={15} />
              {p.contact.email}
            </a>
          )}
        </section>
      )}

      {p.canSeeStats && <StatsSection member={p} self={self} />}
    </div>
  );
}

function Chips({
  label,
  items,
  tone = 'neutral',
}: {
  label: string;
  items: string[];
  tone?: 'neutral' | 'accent';
}) {
  if (!items.length) return null;
  return (
    <>
      <dt className="pt-1 kicker">{label}</dt>
      <dd className="m-0 flex flex-wrap gap-1.5">
        {items.map((q) => (
          <Tag key={q} tone={tone} className="text-xs">
            {q}
          </Tag>
        ))}
      </dd>
    </>
  );
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');

function StatsSection({ member, self }: { member: TeamProfile; self: boolean }) {
  const [period, setPeriod] = useState<StatsPeriod>('month');
  const range = periodRange(period);
  const { data: st, isPending } = useMemberStats(member.memberId, range);
  const desk = member.roles.some((r) => r.name === 'Front desk') || (st?.totals.booked ?? 0) > 0;

  return (
    <section aria-label="Stats" className="flex flex-col gap-3">
      <SectionHeader
        title={self ? 'Your stats' : 'Stats'}
        aside={
          <Segmented label="Period" options={STATS_PERIODS} value={period} onChange={setPeriod} />
        }
      />
      {isPending || !st ? (
        <Loading label="Loading stats" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-0.5 border-2 border-ink bg-ink">
            {member.takesAppointments && (
              <>
                <Tile>
                  <Stat
                    label="Sessions"
                    value={st.totals.completed}
                    trend={st.daily.map((d) => d.completed)}
                    trendLabel="Sessions per day"
                    sub={`${st.totals.noShows} no-shows`}
                  />
                </Tile>
                <Tile>
                  <Stat label="Patients" value={st.totals.patients} sub="With a completed visit" />
                </Tile>
                <Tile>
                  <Stat
                    label="Plans complete"
                    value={st.totals.plansDone}
                    sub="Patients who finished their plan"
                  />
                </Tile>
                <Tile>
                  <Stat
                    label="Notes on visits"
                    value={pct(st.totals.withNote, st.totals.completed)}
                    sub={`Closed same day ${pct(st.totals.closedSameDay, st.totals.appointments)}`}
                  />
                </Tile>
                {st.totals.revenuePaise !== null && (
                  <Tile>
                    <Stat
                      label="Visit fees"
                      value={inr(st.totals.revenuePaise)}
                      income
                      sub="Completed visits"
                    />
                  </Tile>
                )}
              </>
            )}
            {desk && (
              <>
                <Tile>
                  <Stat
                    label="Bookings"
                    value={st.totals.booked}
                    trend={st.daily.map((d) => d.booked)}
                    trendLabel="Bookings per day"
                  />
                </Tile>
                <Tile>
                  <Stat label="Web requests booked" value={st.totals.webBooked} />
                </Tile>
              </>
            )}
            <Tile>
              <Stat
                label="Entries"
                value={st.totals.entries}
                trend={st.daily.map((d) => d.entries)}
                trendLabel="Entries per day"
                sub={`Logged same day ${pct(st.totals.entriesSameDay, st.totals.entries)}`}
              />
            </Tile>
          </div>
          <StreakCard streak={st.streak} />
          <Badges badges={st.badges} member={member} stats={st} celebrate={self} />
        </>
      )}
    </section>
  );
}

/** Stat cell in a two-column grid; an odd last cell spans the row so no ink gap shows. */
const Tile = ({ children }: { children: ReactNode }) => (
  <div className="bg-white last:odd:col-span-2">{children}</div>
);

function StreakCard({ streak }: { streak: MemberStats['streak'] }) {
  return (
    <section
      aria-label="Streak"
      className="flex items-center gap-4 border-2 border-ink bg-white p-4"
    >
      <div className="grid size-16 flex-none place-items-center border-2 border-ink bg-accent text-[26px] font-extrabold tabular">
        <Rolling value={String(streak.current)} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="text-lg font-extrabold">
          {streak.current === 1 ? '1-day streak' : `${streak.current}-day streak`}
        </div>
        <div className="text-xs text-neutral-700">
          {streak.kind === 'care'
            ? 'Working days with every visit marked done or no-show the same day.'
            : 'Days with entries logged on the day.'}{' '}
          Best in the last year: {streak.best}.
        </div>
        <Ladder
          total={14}
          done={Math.min(streak.current, 14)}
          label={`${streak.current} days in a row`}
        />
      </div>
    </section>
  );
}

const SEEN_KEY = (memberId: string) => `atp.badges.seen.${memberId}`;

function readSeen(memberId: string): string[] | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY(memberId));
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

/**
 * Badges earned since this phone last showed your profile get a New tag, the stamp and a short
 * celebration. The first visit only remembers what is already earned.
 */
function Badges({
  badges,
  member,
  stats,
  celebrate,
}: {
  badges: Badge[];
  member: TeamProfile;
  stats: MemberStats;
  celebrate: boolean;
}) {
  const [seen] = useState(() => (celebrate ? readSeen(member.memberId) : null));
  const party = useCelebrate();
  const earned = badges.filter((b) => b.earnedOn);
  const fresh = seen ? earned.filter((b) => !seen.includes(b.key)).map((b) => b.key) : [];
  const groups = new Set([
    ...(member.takesAppointments ? ['care'] : []),
    ...(member.roles.some((r) => r.name === 'Front desk') || stats.totals.booked > 0
      ? ['desk']
      : []),
    'money',
  ]);
  const shown = [...earned, ...badges.filter((b) => !b.earnedOn && groups.has(b.group))];
  const freshKey = fresh.join(',');

  useEffect(() => {
    if (!celebrate) return;
    try {
      localStorage.setItem(SEEN_KEY(member.memberId), JSON.stringify(earned.map((b) => b.key)));
    } catch {
      // Storage blocked: badges just won't be marked new next time.
    }
    if (freshKey) party(document.querySelector('[data-badges]'));
    // Once per set of newly earned badges.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrate, member.memberId, freshKey]);

  if (!shown.length) return null;
  return (
    <section aria-label="Badges" data-badges className="flex flex-col gap-2">
      <SectionHeader title="Badges" aside={`${earned.length} earned`} />
      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {shown.map((b) => {
          const got = !!b.earnedOn;
          const isNew = fresh.includes(b.key);
          return (
            <li
              key={b.key}
              className={cn(
                'flex items-center gap-3 p-3',
                got
                  ? 'border-2 border-ink bg-white'
                  : 'border-2 border-dashed border-neutral-400 text-neutral-700',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-10 flex-none place-items-center border-2',
                  got ? 'border-ink bg-accent text-ink' : 'border-neutral-400 text-neutral-500',
                  isNew && 'animate-stamp',
                )}
              >
                {got ? <Award size={20} /> : <Lock size={16} />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-2 text-sm font-bold">
                  {b.label}
                  {isNew && (
                    <Tag tone="warn" className="animate-stamp">
                      New
                    </Tag>
                  )}
                </span>
                <span className="text-xs">
                  {got ? `Earned ${shortWeekday(b.earnedOn!)}` : b.description}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
