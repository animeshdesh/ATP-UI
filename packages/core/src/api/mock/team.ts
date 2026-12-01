/*
 * In-memory L22/L23 (team, profiles, stats) with the contract's shapes, for `VITE_AUTH=mock` and
 * tests (D-012). Figures are deterministic per person and day.
 */
import type {
  Badge,
  MemberStats,
  MyProfile,
  TeamComparison,
  TeamMember,
  TeamProfile,
  UpdateMyProfile,
} from '../../types';
import { ApiError } from '../errors';
import { initials } from '../session';
import { memberIdOf, mockMembers, mockProfiles, mockScope, mockUserKey } from './l2';

const BRANCH = {
  kvn: { id: 'br-kvn', name: 'Karvenagar' },
  ktd: { id: 'br-ktd', name: 'Kothrud' },
  wrj: { id: 'br-wrj', name: 'Warje' },
};

type Hours = TeamProfile['hours'];
const H = (weekday: number, start: string, end: string, branchId: string, home = false) => ({
  weekday,
  start,
  end,
  branchId,
  visitType: home ? ('home' as const) : ('clinic' as const),
});
const weekdays = (rows: (d: number) => Hours) => [0, 1, 2, 3, 4].flatMap(rows);

/** Seed profile details per person key. */
const SEED: Record<
  string,
  {
    designation: string | null;
    registrationNo: string | null;
    partner: boolean;
    hours: Hours;
    about: Omit<MyProfile, 'photoUrl'>;
  }
> = {
  Sameer: {
    designation: 'Founder · Senior Physiotherapist',
    registrationNo: 'MSOTPT/II/3712',
    partner: true,
    hours: weekdays((d) => [H(d, '09:00', '14:00', 'br-kvn'), H(d, '17:00', '20:00', 'br-wrj')]),
    about: {
      bio: 'Founded ATP Rehab in 2019. Sports injuries and return-to-play for runners and cricketers.',
      qualifications: ['BPT', 'MPT (Musculoskeletal)', 'Certified Dry Needling'],
      specialisations: ['Sports injuries', 'ACL rehab', 'Running gait'],
      languages: ['Marathi', 'Hindi', 'English'],
    },
  },
  RY: {
    designation: 'Partner · Physiotherapist',
    registrationNo: null,
    partner: true,
    hours: [],
    about: { bio: null, qualifications: ['BPT'], specialisations: [], languages: ['Marathi'] },
  },
  RP: {
    designation: 'Partner · Home-visit Physiotherapist',
    registrationNo: 'MSOTPT/II/4410',
    partner: true,
    hours: weekdays((d) => [
      H(d, '10:00', '14:00', 'br-kvn', true),
      H(d, '16:00', '19:00', 'br-wrj'),
    ]),
    about: {
      bio: 'Home visits for elderly and post-surgical patients across Karvenagar and Warje.',
      qualifications: ['BPT', 'MPT (Neuro)'],
      specialisations: ['Stroke rehab', 'Geriatric care'],
      languages: ['Marathi', 'Hindi'],
    },
  },
  Santosh: {
    designation: 'Partner',
    registrationNo: null,
    partner: true,
    hours: [],
    about: { bio: null, qualifications: [], specialisations: [], languages: [] },
  },
  Anjali: {
    designation: 'Consulting Physiotherapist',
    registrationNo: 'MSOTPT/II/5128',
    partner: false,
    hours: weekdays((d) => [H(d, '09:00', '13:00', 'br-kvn'), H(d, '16:00', '20:00', 'br-ktd')]),
    about: {
      bio: 'Post-operative knee and shoulder rehab; women’s health.',
      qualifications: ['BPT', 'MPT (Ortho)'],
      specialisations: ['Post-op knee', 'Frozen shoulder', 'Women’s health'],
      languages: ['Marathi', 'English'],
    },
  },
  Pooja: {
    designation: 'Front desk',
    registrationNo: null,
    partner: false,
    hours: [],
    about: {
      bio: 'Bookings, payments and patient calls.',
      qualifications: [],
      specialisations: [],
      languages: ['Marathi', 'Hindi', 'English'],
    },
  },
  CA: {
    designation: 'Chartered accountants',
    registrationNo: null,
    partner: false,
    hours: [],
    about: { bio: null, qualifications: ['CA'], specialisations: [], languages: [] },
  },
};

const latency = <T>(v: T, ms = 60) => new Promise<T>((r) => setTimeout(() => r(v), ms));

function aboutOf(key: string): MyProfile {
  const seed = SEED[key]?.about ?? {
    bio: null,
    qualifications: [],
    specialisations: [],
    languages: [],
  };
  const edits = mockProfiles()[key] ?? {};
  return { ...seed, photoUrl: null, ...edits };
}

function card(m: ReturnType<typeof mockMembers>[number]): TeamMember {
  const seed = SEED[m.userId];
  const name = m.displayName || m.fullName;
  const branches = [
    ...new Map(
      (seed?.hours ?? []).map((h) => {
        const b = Object.values(BRANCH).find((x) => x.id === h.branchId)!;
        return [b.id, b] as const;
      }),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
  return {
    memberId: m.id,
    userId: m.userId,
    name,
    initials: initials(name),
    roles: m.roles,
    designation: m.designation ?? seed?.designation ?? null,
    isPartner: !!seed?.partner,
    takesAppointments: (seed?.hours.length ?? 0) > 0 || m.roles.some((r) => r.name === 'Therapist'),
    branches,
    photoUrl: aboutOf(m.userId).photoUrl,
  };
}

const active = () => mockMembers().filter((m) => m.status === 'active');
const canSeeStats = (memberId: string) =>
  memberId === memberIdOf(mockUserKey()) || mockScope('team.stats.view') === 'all';

/** Stable 0..1 noise per (member, day). */
function noise(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const addDays = (d: string, n: number) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const todayIso = () => new Date().toISOString().slice(0, 10);

function days(m: TeamMember, from: string, to: string) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const sunday = new Date(`${d}T00:00:00Z`).getUTCDay() === 0;
    const r = noise(`${m.memberId}:${d}`);
    const care = m.takesAppointments && !sunday;
    const appointments = care ? 3 + Math.floor(r * 4) : 0;
    const noShows = care && r > 0.85 ? 1 : 0;
    const completed = appointments - noShows;
    out.push({
      date: d,
      appointments,
      completed,
      noShows,
      closedSameDay: r > 0.12 ? appointments : appointments - 1,
      withNote: Math.max(0, completed - (r > 0.7 ? 1 : 0)),
      plansDone: care && r > 0.9 ? 1 : 0,
      revenuePaise: completed * 80000,
      booked: m.roles.some((x) => x.name === 'Front desk') && !sunday ? 2 + Math.floor(r * 5) : 0,
      webBooked: m.roles.some((x) => x.name === 'Front desk') && r > 0.6 ? 1 : 0,
      entries: sunday ? 0 : 1 + Math.floor(r * 3),
    });
  }
  return out;
}

function totals(rows: ReturnType<typeof days>, money: boolean) {
  const sum = (k: keyof (typeof rows)[number]) => rows.reduce((n, d) => n + (d[k] as number), 0);
  return {
    appointments: sum('appointments'),
    completed: sum('completed'),
    noShows: sum('noShows'),
    cancelled: 0,
    closedSameDay: sum('closedSameDay'),
    withNote: sum('withNote'),
    plansDone: sum('plansDone'),
    patients: Math.round(sum('completed') / 4),
    revenuePaise: money ? sum('revenuePaise') : null,
    booked: sum('booked'),
    webBooked: sum('webBooked'),
    entries: sum('entries'),
    entriesSameDay: sum('entries'),
  };
}

const BADGES: Array<Omit<Badge, 'earnedOn'>> = [
  {
    key: 'first_session',
    label: 'First session',
    description: 'Completed a first session.',
    group: 'care',
  },
  {
    key: 'sessions_100',
    label: '100 sessions',
    description: '100 completed sessions.',
    group: 'care',
  },
  {
    key: 'sessions_500',
    label: '500 sessions',
    description: '500 completed sessions.',
    group: 'care',
  },
  {
    key: 'first_plan',
    label: 'First plan complete',
    description: 'A patient finished their treatment plan with you.',
    group: 'care',
  },
  {
    key: 'plans_10',
    label: '10 plans complete',
    description: 'Ten patients finished their plans with you.',
    group: 'care',
  },
  {
    key: 'notes_week',
    label: 'Notes every visit',
    description: 'A week where every completed visit has your note.',
    group: 'care',
  },
  {
    key: 'streak_7',
    label: '7-day streak',
    description: 'Seven working days in a row, everything closed the same day.',
    group: 'care',
  },
  {
    key: 'streak_30',
    label: '30-day streak',
    description: 'Thirty working days in a row, everything closed the same day.',
    group: 'care',
  },
  {
    key: 'bookings_100',
    label: '100 bookings',
    description: '100 appointments booked.',
    group: 'desk',
  },
  {
    key: 'web_25',
    label: '25 web requests',
    description: '25 booking requests from the web turned into appointments.',
    group: 'desk',
  },
  {
    key: 'entries_100',
    label: '100 entries',
    description: '100 entries recorded in ATP Money.',
    group: 'money',
  },
];

const EARNED: Record<string, Record<string, string>> = {
  Sameer: {
    first_session: '2026-10-01',
    sessions_100: '2026-10-21',
    first_plan: '2026-10-09',
    streak_7: '2026-10-12',
    entries_100: '2026-10-26',
  },
  Anjali: {
    first_session: '2026-10-01',
    first_plan: '2026-10-15',
    notes_week: '2026-10-11',
    streak_7: '2026-10-09',
  },
  RP: { first_session: '2026-10-02', notes_week: '2026-10-18' },
  Pooja: { bookings_100: '2026-10-24', entries_100: '2026-10-28', web_25: '2026-11-02' },
};

function find(memberId: string) {
  const m = active().find((x) => x.id === memberId);
  if (!m) throw new ApiError(404, 'Member not found', 'not_found');
  return m;
}

export const mockTeam = {
  async list(): Promise<TeamMember[]> {
    return latency(
      active()
        .map(card)
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
  },

  async get(memberId: string): Promise<TeamProfile> {
    const m = find(memberId);
    const seed = SEED[m.userId];
    const self = memberId === memberIdOf(mockUserKey());
    const { photoUrl: _p, ...about } = aboutOf(m.userId);
    return latency({
      ...card(m),
      ...about,
      registrationNo: m.registrationNo ?? seed?.registrationNo ?? null,
      joinedAt: m.joinedAt,
      hours: seed?.hours ?? [],
      contact:
        self || mockScope('settings.users.invite') !== 'none'
          ? { phone: m.phone, email: m.email }
          : null,
      canSeeStats: canSeeStats(memberId),
    });
  },

  async stats(memberId: string, range: { from: string; to: string }): Promise<MemberStats> {
    if (!canSeeStats(memberId))
      throw new ApiError(403, "Only you and Owners can see someone's stats", 'forbidden');
    const m = card(find(memberId));
    const rows = days(m, range.from, range.to);
    const money =
      mockScope('finance.report.view') === 'all' || mockScope('patients.manage') === 'all';
    const earned = EARNED[m.userId] ?? {};
    const care = m.takesAppointments;
    const recent = days(m, addDays(todayIso(), -40), todayIso());
    let current = 0;
    for (let i = recent.length - 1; i >= 0; i--) {
      const d = recent[i]!;
      if (care ? d.appointments === 0 : d.entries === 0) continue;
      if (care ? d.closedSameDay < d.appointments : false) break;
      current++;
    }
    return latency({
      memberId,
      period: range,
      totals: totals(rows, money),
      daily: rows.map((d) => ({
        date: d.date,
        completed: d.completed,
        booked: d.booked,
        entries: d.entries,
      })),
      streak: { kind: care ? 'care' : 'entries', current, best: Math.max(current, 11) },
      badges: BADGES.map((b) => ({ ...b, earnedOn: earned[b.key] ?? null })),
    });
  },

  async comparison(range: { from: string; to: string }): Promise<TeamComparison> {
    if (mockScope('team.stats.view') !== 'all')
      throw new ApiError(403, 'Requires team.stats.view', 'forbidden');
    const members = active().map(card);
    return latency({
      period: range,
      members: members.map((m) => {
        const rows = days(m, range.from, range.to);
        return {
          memberId: m.memberId,
          name: m.name,
          initials: m.initials,
          photoUrl: m.photoUrl,
          totals: totals(rows, true),
          dailyCompleted: rows.map((d) => d.completed),
        };
      }),
    });
  },

  async updateMyProfile(patch: UpdateMyProfile): Promise<MyProfile> {
    const key = mockUserKey();
    const current = aboutOf(key);
    const next = {
      ...current,
      ...(patch.bio !== undefined ? { bio: patch.bio || null } : {}),
      ...(patch.qualifications ? { qualifications: patch.qualifications } : {}),
      ...(patch.specialisations ? { specialisations: patch.specialisations } : {}),
      ...(patch.languages ? { languages: patch.languages } : {}),
    };
    mockProfiles()[key] = next;
    return latency(next);
  },

  async uploadPhoto(file: Blob): Promise<{ photoUrl: string }> {
    const key = mockUserKey();
    const photoUrl =
      typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : `mock-photo:${key}`;
    mockProfiles()[key] = { ...aboutOf(key), photoUrl };
    return latency({ photoUrl });
  },

  async deletePhoto(): Promise<void> {
    const key = mockUserKey();
    mockProfiles()[key] = { ...aboutOf(key), photoUrl: null };
    return latency(undefined);
  },
};
