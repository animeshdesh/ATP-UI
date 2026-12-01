/*
 * In-memory V2a API (L9–L12 of atp-backend docs/V2.md) with the same shapes and error codes the
 * backend will return, for tests and `VITE_AUTH=mock` (D-012). Scopes follow the signed-in mock
 * role: `own` means appointments where I am the therapist, and patients I have an appointment with.
 */
import { ApiError, addDays, todayIso, type PermissionKey, type ReportFile } from '@atp/core';
import {
  PEOPLE,
  memberIdOf,
  mockL2,
  mockRole,
  mockScope,
  mockUserKey,
  mockMembers,
} from '@atp/core/mock';
import type {
  Appointment,
  AppointmentPatch,
  Bill,
  BillDraft,
  BillSettings,
  Branch,
  CalendarData,
  ConvertInquiry,
  Inquiry,
  InquiryCounts,
  InquiryRequest,
  InquiryStatus,
  NewAppointment,
  NewBill,
  NewBranch,
  NewPackage,
  NewPatient,
  NewPayment,
  NewPatientNote,
  UpdateBillSettings,
  UpdateBranch,
  UpdatePatient,
  UpdateInquiry,
  NewTimeOff,
  Package,
  Patient,
  PaymentKind,
  ConvertResult,
  PatientNote,
  PatientProfile,
  PatientSummary,
  Payment,
  PublicBill,
  PublicClinic,
  PushSubscriptionBody,
  StatusChange,
  Therapist,
  TimeOff,
  WorkingHours,
} from '@/domain/types';
import { samePhone } from '@/lib/contact';
import { at, dateOf, dayMonth, minutesOf, toMinutes, weekdayOf } from '@/lib/time';
import {
  THERAPIST_IDS,
  seedAppointments,
  seedBranches,
  seedHours,
  seedInquiries,
  seedNotes,
  seedPackages,
  seedPatients,
  seedPayments,
  seedTimeOff,
  type StoredPackage,
} from './seed';

export const PUBLIC_SLUG = 'atp-rehab';

function fresh() {
  const patients = seedPatients();
  return {
    branches: seedBranches(),
    hours: seedHours(),
    timeOff: seedTimeOff(),
    patients,
    appointments: seedAppointments(patients),
    inquiries: seedInquiries(),
    notes: seedNotes(),
    packages: seedPackages(),
    payments: seedPayments(),
    /** Payments made before fees existed settle earlier visits (migration backfill, D-052). */
    opening: {} as Record<string, number>,
    publicSubmits: 0,
    /** Push endpoints saved by this browser's members (D-054). */
    push: new Set<string>(),
    /** Bills (L17, D-056): header settings, next number per year, issued bills. */
    billSettings: {
      headerName: null as string | null,
      tagline: null as string | null,
      phone: null as string | null,
      website: null as string | null,
      registrationNo: null as string | null,
      hasLogo: false,
      numberPrefix: 'PD',
      labelClinic: 'Physiotherapy treatment session',
      labelHome: 'Physiotherapy home visit session',
      certificatePurpose: 'For Insurance claim',
    },
    billNext: {} as Record<number, number>,
    bills: [] as Bill[],
    seq: 1000,
  };
}

function isPackageSale(p: Payment) {
  return p.description.startsWith('Package');
}

function withOpening(d: ReturnType<typeof fresh>) {
  for (const p of d.payments)
    if (!isPackageSale(p)) d.opening[p.patientId] = (d.opening[p.patientId] ?? 0) + p.amountPaise;
  return d;
}

let db = withOpening(fresh());

/** Endpoints the mock API holds, for tests. */
export const mockPushEndpoints = () => [...db.push];

export function resetMockPatients() {
  db = withOpening(fresh());
}

const latency = <T>(value: T, ms = 80): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms));
const fail = (status: number, message: string, code: string) =>
  Promise.reject(new ApiError(status, message, code));
const nextId = (prefix: string) => `${prefix}-${++db.seq}`;

const me = () => memberIdOf(mockUserKey());

function need(key: PermissionKey, min: 'own' | 'all' = 'own') {
  const s = mockScope(key);
  if (s === 'none' || (min === 'all' && s !== 'all'))
    throw new ApiError(403, "You don't have access to this.", 'forbidden');
  return s;
}

const isMine = (a: Appointment) => a.therapistId === me();

/** Patients a scope-`own` member may see: those with an appointment where they are the therapist. */
const visiblePatient = (scope: string, patientId: string) =>
  scope === 'all' || db.appointments.some((a) => a.patientId === patientId && isMine(a));

const overlaps = (
  a: { startsAt: string; endsAt: string },
  b: { startsAt: string; endsAt: string },
) => a.startsAt < b.endsAt && b.startsAt < a.endsAt;

function insideHours(therapistId: string, branchId: string, startsAt: string, endsAt: string) {
  const date = dateOf(startsAt);
  const s = minutesOf(startsAt);
  const e = minutesOf(endsAt);
  return (db.hours[therapistId] ?? []).some(
    (h) =>
      h.weekday === weekdayOf(date) &&
      h.branchId === branchId &&
      toMinutes(h.start) <= s &&
      e <= toMinutes(h.end),
  );
}

/** The DB exclusion constraint (A-02): one confirmed appointment per therapist at a time. */
function clash(
  therapistId: string,
  range: { startsAt: string; endsAt: string },
  ignoreId?: string,
) {
  return db.appointments.some(
    (a) =>
      a.therapistId === therapistId &&
      a.status === 'confirmed' &&
      a.id !== ignoreId &&
      overlaps(a, range),
  );
}

function onLeave(therapistId: string, range: { startsAt: string; endsAt: string }) {
  return db.timeOff.some(
    (o) => o.memberId === therapistId && overlaps({ startsAt: o.from, endsAt: o.to }, range),
  );
}

type PayStatus = 'paid' | 'part' | 'pending';
interface Charge {
  id: string;
  amount: number;
  paid: number;
  status: PayStatus;
}

/**
 * Every charge with what is paid on it (app.patient_charges, D-057): a package's own sale money
 * pays it first; other payments settle the opening, then the oldest charges.
 */
function charges(patientId: string): Charge[] {
  const pays = db.payments.filter((p) => p.patientId === patientId);
  const list = [
    ...db.appointments
      .filter((a) => a.patientId === patientId && a.status === 'completed' && a.feePaise != null)
      .map((a) => ({ id: a.id, at: a.startsAt, amount: a.feePaise!, direct: 0 })),
    ...db.packages
      .filter((k) => k.patientId === patientId)
      .map((k) => ({
        id: k.id,
        at: k.createdAt,
        amount: k.pricePaise,
        direct: Math.min(
          pays.find((p) => p.id === k.transactionId)?.amountPaise ?? 0,
          k.pricePaise,
        ),
      })),
  ].sort((x, y) => Date.parse(x.at) - Date.parse(y.at) || x.id.localeCompare(y.id));
  const avail =
    pays.reduce((n, p) => n + p.amountPaise, 0) -
    list.reduce((n, c) => n + c.direct, 0) -
    (db.opening[patientId] ?? 0);
  let used = 0;
  return list.map((c) => {
    const rest = c.amount - c.direct;
    const paid = c.direct + Math.max(0, Math.min(rest, avail - used));
    used += rest;
    return {
      id: c.id,
      amount: c.amount,
      paid,
      status: paid >= c.amount ? 'paid' : paid > 0 ? 'part' : 'pending',
    };
  });
}

/** Owed (+) or paid ahead (−): opening + visit fees + package prices − every payment. */
function owed(patientId: string) {
  const fees = db.appointments
    .filter((a) => a.patientId === patientId && a.status === 'completed')
    .reduce((n, a) => n + (a.feePaise ?? 0), 0);
  const prices = db.packages
    .filter((k) => k.patientId === patientId)
    .reduce((n, k) => n + k.pricePaise, 0);
  const paid = db.payments
    .filter((p) => p.patientId === patientId)
    .reduce((n, p) => n + p.amountPaise, 0);
  return (db.opening[patientId] ?? 0) + fees + prices - paid;
}

function visitDues(patientId: string): Record<string, Charge> {
  return Object.fromEntries(charges(patientId).map((c) => [c.id, c]));
}

/** The contract shape, with payment figures for patients.manage = all only. */
function packageView({ transactionId: _t, createdAt: _c, ...k }: StoredPackage): Package {
  const c = seesDues() ? charges(k.patientId).find((x) => x.id === k.id) : undefined;
  return { ...k, paidPaise: c?.paid ?? null, paymentStatus: c?.status ?? null };
}

const seesDues = () => mockScope('patients.manage') === 'all';

function summary(p: Patient): PatientSummary {
  const appts = db.appointments
    .filter((a) => a.patientId === p.id)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const now = new Date().toISOString();
  const done = appts.filter((a) => a.status === 'completed');
  const next = appts.find((a) => a.status === 'confirmed' && a.endsAt >= now) ?? null;
  const latest = [...appts].reverse().find((a) => a.status !== 'cancelled');
  const pkg =
    db.packages.find((k) => k.patientId === p.id && k.sessionsUsed < k.sessionsTotal) ?? null;
  return {
    ...p,
    therapistId: latest?.therapistId ?? null,
    visits: done.length,
    noShows: appts.filter((a) => a.status === 'no_show').length,
    lastVisit: done.at(-1)?.startsAt ?? null,
    nextAppointment: next,
    activePackage: pkg && packageView(pkg),
    sessionsDone: done.length,
    pendingPaise: seesDues() ? Math.max(owed(p.id), 0) : null,
    advancePaise: seesDues() ? Math.max(-owed(p.id), 0) : null,
  };
}

const KIND_LABEL: Record<PaymentKind, string> = {
  session: 'Session',
  assessment: 'Assessment',
  home_visit: 'Home visit',
  package: 'Package',
  other: 'Payment',
};

/** Same descriptions as the backend (patients/service.ts): "Session · 28 Oct", "Package · 10 sessions". */
function recordIncome(patientId: string, v: NewPayment, detail?: string): Payment {
  const pay: Payment = {
    id: nextId('pay'),
    patientId,
    amountPaise: v.amountPaise,
    mode: v.mode,
    occurredOn: v.entryDate ?? todayIso(),
    description: detail ? `${KIND_LABEL[v.kind]} · ${detail}` : KIND_LABEL[v.kind],
    branchId: v.branchId,
  };
  db.payments.push(pay);
  return pay;
}

function makeAppointment(v: NewAppointment, extra: Partial<Appointment> = {}): Appointment {
  const p = db.patients.find((x) => x.id === v.patientId);
  if (!p) throw new ApiError(404, 'Patient not found.', 'not_found');
  if (!(v.endsAt > v.startsAt)) throw new ApiError(400, 'End must be after start.', 'bad_request');
  if (clash(v.therapistId, v)) throw new ApiError(409, 'That slot was just taken.', 'slot_taken');
  if (
    !v.force &&
    (!insideHours(v.therapistId, v.branchId, v.startsAt, v.endsAt) || onLeave(v.therapistId, v))
  )
    throw new ApiError(409, 'Outside working hours.', 'outside_hours');
  return {
    id: nextId('ap'),
    patientId: p.id,
    patientName: p.fullName,
    patientPhone: p.phone,
    therapistId: v.therapistId,
    branchId: v.branchId,
    visitType: v.visitType ?? 'clinic',
    homeAddress: v.visitType === 'home' ? (v.homeAddress ?? p.address) : null,
    startsAt: v.startsAt,
    endsAt: v.endsAt,
    status: 'confirmed',
    statusReason: null,
    statusNote: null,
    source: v.source ?? 'phone',
    notes: v.notes ?? null,
    inquiryId: null,
    packageId: null,
    feePaise: null,
    ...extra,
  };
}

function freeSlots(
  therapistId: string,
  branchId: string,
  date: string,
  duration: number,
): string[] {
  const today = todayIso();
  if (date < today) return [];
  const earliest = date === today ? Math.ceil(minutesOf(new Date().toISOString()) / 15) * 15 : 0;
  const busy = [
    ...db.appointments.filter((a) => a.therapistId === therapistId && a.status === 'confirmed'),
    ...db.timeOff
      .filter((o) => o.memberId === therapistId)
      .map((o) => ({ startsAt: o.from, endsAt: o.to })),
  ];
  const out: string[] = [];
  for (const h of db.hours[therapistId] ?? []) {
    if (h.weekday !== weekdayOf(date) || h.branchId !== branchId) continue;
    let t = Math.max(toMinutes(h.start), earliest);
    while (t + duration <= toMinutes(h.end)) {
      const range = { startsAt: at(date, t), endsAt: at(date, t + duration) };
      if (busy.some((b) => overlaps(b, range))) t += 15;
      else {
        out.push(range.startsAt);
        t += duration;
      }
    }
  }
  return out.sort();
}

// --- bills (L17, D-056): same rules as the backend's app.billable_visits ---------------------------

interface Billable {
  appointmentId: string;
  visitDate: string;
  visitType: 'clinic' | 'home';
  therapistId: string;
  packageId: string | null;
  amountPaise: number;
  paid: boolean;
  billNumber: string | null;
}

/** Charged, completed visits: paid as in app.patient_charges (D-057); package visits an even price share. */
function billable(patientId: string): Billable[] {
  const status = new Map(charges(patientId).map((c) => [c.id, c.status]));
  const used: Record<string, number> = {};
  return db.appointments
    .filter(
      (a) =>
        a.patientId === patientId &&
        a.status === 'completed' &&
        (a.packageId || (a.feePaise ?? 0) > 0),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((a) => {
      let amount = a.feePaise ?? 0;
      if (a.packageId) {
        const k = db.packages.find((x) => x.id === a.packageId)!;
        const n = (used[k.id] = (used[k.id] ?? 0) + 1);
        const share = Math.floor(k.pricePaise / k.sessionsTotal);
        amount = share + (n === k.sessionsTotal ? k.pricePaise - share * k.sessionsTotal : 0);
      }
      const bill = db.bills.find(
        (b) => !b.voidedAt && b.lines.some((l) => l.appointmentId === a.id),
      );
      return {
        appointmentId: a.id,
        visitDate: dateOf(a.startsAt),
        visitType: a.visitType,
        therapistId: a.therapistId,
        packageId: a.packageId,
        amountPaise: amount,
        paid: status.get(a.packageId ?? a.id) === 'paid',
        billNumber: bill?.number ?? null,
      };
    });
}

function defaultPeriod(visits: Billable[]) {
  const open = visits.filter((v) => !v.billNumber);
  const firstUnpaid = open.find((v) => !v.paid);
  const paid = open.filter((v) => v.paid && (!firstUnpaid || v.visitDate < firstUnpaid.visitDate));
  return paid.length ? { from: open[0]!.visitDate, to: paid.at(-1)!.visitDate } : null;
}

const inPeriod = (visits: Billable[], from: string, to: string) =>
  visits.filter((v) => !v.billNumber && v.visitDate >= from && v.visitDate <= to);

function mainTherapist(visits: Billable[]) {
  const n = new Map<string, number>();
  for (const v of visits) n.set(v.therapistId, (n.get(v.therapistId) ?? 0) + 1);
  let best: string | null = null;
  for (const v of [...visits].reverse())
    if (best === null || n.get(v.therapistId)! > n.get(best)!) best = v.therapistId;
  return best;
}

const billLabel = (v: Billable) =>
  v.visitType === 'home' ? db.billSettings.labelHome : db.billSettings.labelClinic;
const billYear = () => Number(todayIso().slice(0, 4));
const billNumber = (year: number, seq: number) =>
  `${db.billSettings.numberPrefix}/${String(year % 100).padStart(2, '0')}/${String(seq).padStart(3, '0')}`;
const billToken = (b: Bill) => b.verifyUrl.split('/verify/')[1]!;

function billSettingsView(): BillSettings {
  const year = billYear();
  const next = db.billNext[year] ?? 1;
  return {
    ...db.billSettings,
    clinicName: 'ATP Rehab',
    year,
    nextNumber: next,
    nextLabel: billNumber(year, next),
  };
}

function bills() {
  need('patients.manage', 'all');
}

export const mockPatients = {
  // --- public (no session) -------------------------------------------------------------------
  async getPublicClinic(slug: string): Promise<PublicClinic> {
    if (slug !== PUBLIC_SLUG) return fail(404, 'Clinic not found.', 'not_found');
    return latency({
      name: 'ATP Rehab',
      branches: db.branches
        .filter((b) => b.isPublic && !b.archivedAt)
        .map(({ id, name, code, address, phone }) => ({ id, name, code, address, phone })),
    });
  },

  async submitInquiry(slug: string, v: InquiryRequest): Promise<{ ok: true }> {
    if (slug !== PUBLIC_SLUG) return fail(404, 'Clinic not found.', 'not_found');
    // Honeypot: bots fill every field. Answer as if it worked.
    if (v.website) return latency({ ok: true });
    if (++db.publicSubmits > 5) return fail(429, 'Too many requests.', 'rate_limited');
    const branch = db.branches.find((b) => b.id === v.branchId && b.isPublic && !b.archivedAt);
    if (!branch) return fail(400, 'Pick a branch.', 'bad_request');
    db.inquiries.unshift({
      id: nextId('inq'),
      fullName: v.fullName.trim(),
      phone: v.phone,
      email: v.email || null,
      preferredDate: v.preferredDate ?? null,
      preferredSlot: v.preferredSlot ?? 'any',
      reason: v.reason || null,
      branchId: branch.id,
      status: 'new',
      closeReason: null,
      patientId: null,
      appointmentId: null,
      createdAt: new Date().toISOString(),
    });
    return latency({ ok: true }, 200);
  },

  // --- branches, therapists, availability -----------------------------------------------------
  async listBranches(): Promise<Branch[]> {
    return latency(db.branches);
  },

  async createBranch(v: NewBranch): Promise<Branch> {
    need('settings.branches.manage');
    if (db.branches.some((b) => b.code === v.code))
      return fail(409, 'Another branch uses this code.', 'code_in_use');
    const b: Branch = {
      ...v,
      address: v.address ?? null,
      phone: v.phone ?? null,
      isPublic: v.isPublic ?? true,
      id: nextId('br'),
      archivedAt: null,
    };
    db.branches.push(b);
    return latency(b);
  },

  async updateBranch(id: string, v: UpdateBranch): Promise<Branch> {
    need('settings.branches.manage');
    const b = db.branches.find((x) => x.id === id);
    if (!b) return fail(404, 'Branch not found.', 'not_found');
    if (v.code && db.branches.some((x) => x.code === v.code && x.id !== id))
      return fail(409, 'Another branch uses this code.', 'code_in_use');
    const { archived, ...rest } = v;
    Object.assign(b, rest);
    if (archived !== undefined) b.archivedAt = archived ? new Date().toISOString() : null;
    return latency(b);
  },

  async listTherapists(): Promise<Therapist[]> {
    const members = mockMembers().filter(
      (m) => THERAPIST_IDS.includes(m.id) && m.status === 'active',
    );
    return latency(
      members.map((m) => {
        const p = PEOPLE[m.userId]!;
        return {
          memberId: m.id,
          fullName: p.fullName,
          shortName: shortOf(p.fullName),
          takesAppointments: true,
          initials: p.initials,
        };
      }),
    );
  },

  async getWorkingHours(memberId: string): Promise<WorkingHours[]> {
    const s = need('appointments.manage');
    if (s === 'own' && memberId !== me())
      return fail(403, "You don't have access to this.", 'forbidden');
    return latency(db.hours[memberId] ?? []);
  },

  async setWorkingHours(memberId: string, rows: WorkingHours[]): Promise<WorkingHours[]> {
    const s = need('appointments.manage');
    if (s === 'own' && memberId !== me())
      return fail(403, "You don't have access to this.", 'forbidden');
    if (rows.some((r) => toMinutes(r.start) >= toMinutes(r.end)))
      return fail(400, 'Each row must end after it starts.', 'bad_request');
    db.hours[memberId] = rows;
    return latency(rows);
  },

  async listTimeOff(): Promise<TimeOff[]> {
    const s = need('appointments.manage');
    return latency(
      db.timeOff
        .filter((o) => s === 'all' || o.memberId === me())
        .sort((a, b) => a.from.localeCompare(b.from)),
    );
  },

  async createTimeOff(v: NewTimeOff): Promise<TimeOff> {
    const s = need('appointments.manage');
    if (s === 'own' && v.memberId !== me())
      return fail(403, "You don't have access to this.", 'forbidden');
    if (!(v.to > v.from)) return fail(400, 'End must be after start.', 'bad_request');
    const o: TimeOff = { ...v, reason: v.reason ?? null, id: nextId('off') };
    db.timeOff.push(o);
    return latency(o);
  },

  async deleteTimeOff(id: string): Promise<void> {
    need('appointments.manage');
    db.timeOff = db.timeOff.filter((o) => o.id !== id);
    return latency(undefined);
  },

  async getFreeSlots(q: {
    therapistId: string;
    branchId: string;
    date: string;
    duration: number;
  }): Promise<string[]> {
    need('appointments.manage');
    return latency(freeSlots(q.therapistId, q.branchId, q.date, q.duration), 40);
  },

  // --- calendar ---------------------------------------------------------------------------------
  async getCalendar(q: { from: string; to: string }): Promise<CalendarData> {
    const s = need('appointments.manage');
    const from = at(q.from, 0);
    const to = at(addDays(q.to, 1), 0);
    return latency({
      appointments: db.appointments.filter(
        (a) => a.startsAt >= from && a.startsAt < to && (s === 'all' || isMine(a)),
      ),
      timeOff: db.timeOff.filter(
        (o) => o.from < to && o.to > from && (s === 'all' || o.memberId === me()),
      ),
    });
  },

  async createAppointment(v: NewAppointment): Promise<Appointment> {
    const s = need('appointments.manage');
    if (s === 'own' && v.therapistId !== me())
      return fail(403, "You don't have access to this.", 'forbidden');
    try {
      const a = makeAppointment(v);
      db.appointments.push(a);
      return latency(a);
    } catch (e) {
      return Promise.reject(e);
    }
  },

  async updateAppointment(id: string, v: AppointmentPatch): Promise<Appointment> {
    const s = need('appointments.manage');
    const a = db.appointments.find((x) => x.id === id);
    if (!a || (s === 'own' && !isMine(a))) return fail(404, 'Appointment not found.', 'not_found');
    const next = { ...a, ...v, homeAddress: v.homeAddress ?? a.homeAddress };
    if (clash(next.therapistId, next, id))
      return fail(409, 'That slot was just taken.', 'slot_taken');
    if (
      !v.force &&
      (!insideHours(next.therapistId, next.branchId, next.startsAt, next.endsAt) ||
        onLeave(next.therapistId, next))
    )
      return fail(409, 'Outside working hours.', 'outside_hours');
    const { force: _force, ...patch } = v;
    Object.assign(a, patch);
    return latency(a);
  },

  async writeOffFee(id: string): Promise<Appointment> {
    need('appointments.manage');
    if (!seesDues())
      return fail(403, 'Only the front desk and owners can write off dues', 'forbidden');
    const a = db.appointments.find((x) => x.id === id);
    if (!a) return fail(404, 'Appointment not found.', 'not_found');
    const c = charges(a.patientId).find((x) => x.id === id);
    if (!c || c.status === 'paid')
      return fail(409, 'Nothing is pending on this visit', 'nothing_pending');
    a.feePaise = c.paid > 0 ? c.paid : null;
    return latency(a);
  },

  async setAppointmentStatus(id: string, v: StatusChange): Promise<Appointment> {
    const s = need('appointments.manage');
    const a = db.appointments.find((x) => x.id === id);
    if (!a || (s === 'own' && !isMine(a))) return fail(404, 'Appointment not found.', 'not_found');
    if (v.status === 'confirmed') {
      const billed = db.bills.find(
        (b) => !b.voidedAt && b.lines.some((l) => l.appointmentId === id),
      );
      if (billed)
        return fail(
          409,
          `This visit is on bill ${billed.number}; void the bill first`,
          'visit_billed',
        );
      if (clash(a.therapistId, a, id)) return fail(409, 'That slot was just taken.', 'slot_taken');
      if (a.packageId) {
        const k = db.packages.find((x) => x.id === a.packageId);
        if (k) k.sessionsUsed -= 1;
      }
      Object.assign(a, {
        status: 'confirmed',
        statusReason: null,
        statusNote: null,
        packageId: null,
        feePaise: null,
      });
      return latency(a);
    }
    if (a.status !== 'confirmed')
      return fail(409, 'This appointment is already closed.', 'conflict');
    if (v.status === 'completed') {
      if (v.packageId && v.feePaise != null)
        return fail(400, 'A package visit has no fee.', 'bad_request');
      if (v.packageId) {
        const k = db.packages.find((x) => x.id === v.packageId && x.patientId === a.patientId);
        if (!k) return fail(404, 'Package not found.', 'not_found');
        if (k.sessionsUsed >= k.sessionsTotal)
          return fail(409, 'No sessions left in this package.', 'package_exhausted');
        k.sessionsUsed += 1;
        a.packageId = k.id;
      }
      if (v.payment)
        recordIncome(
          a.patientId,
          { ...v.payment, branchId: a.branchId },
          dayMonth(dateOf(a.startsAt)),
        );
      a.feePaise = v.packageId ? null : (v.feePaise ?? null);
      a.status = 'completed';
    } else {
      Object.assign(a, { status: v.status, statusReason: v.reason, statusNote: v.note ?? null });
    }
    return latency(a);
  },

  // --- inquiries --------------------------------------------------------------------------------
  async listInquiries(status?: InquiryStatus): Promise<Inquiry[]> {
    need('patients.manage', 'all');
    return latency(
      db.inquiries
        .filter((i) => !status || i.status === status)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  },

  async inquiryCounts(): Promise<InquiryCounts> {
    need('patients.manage', 'all');
    const c: InquiryCounts = { new: 0, contacted: 0, booked: 0, closed: 0 };
    for (const i of db.inquiries) c[i.status] += 1;
    return latency(c, 40);
  },

  async updateInquiry(id: string, v: UpdateInquiry): Promise<Inquiry> {
    need('patients.manage', 'all');
    const i = db.inquiries.find((x) => x.id === id);
    if (!i) return fail(404, 'Request not found.', 'not_found');
    if (i.status === 'booked')
      return fail(409, 'This request is already booked.', 'inquiry_closed');
    if (v.status === 'closed' && !v.closeReason) return fail(400, 'Pick a reason.', 'bad_request');
    Object.assign(i, {
      status: v.status,
      closeReason: v.status === 'closed' ? (v.closeReason ?? null) : null,
    });
    return latency(i);
  },

  async convertInquiry(id: string, v: ConvertInquiry): Promise<ConvertResult> {
    need('patients.manage', 'all');
    const i = db.inquiries.find((x) => x.id === id);
    if (!i) return fail(404, 'Request not found.', 'not_found');
    if (i.status === 'booked' || i.status === 'closed')
      return fail(409, 'This request is already closed.', 'inquiry_closed');
    let patient =
      (v.patientId && db.patients.find((p) => p.id === v.patientId)) ||
      db.patients.find((p) => samePhone(p.phone, i.phone));
    const created = !patient;
    if (!patient) {
      patient = {
        id: nextId('pt'),
        fullName: i.fullName,
        phone: i.phone,
        email: i.email,
        dateOfBirth: null,
        age: null,
        gender: 'unspecified',
        address: null,
        referralSource: 'other',
        referralNote: 'Web request',
        chiefComplaint: i.reason,
        branchId: i.branchId,
        plannedSessions: null,
        createdAt: new Date().toISOString(),
      };
    }
    let appointment: Appointment | null = null;
    try {
      if (created) db.patients.push(patient);
      if (v.appointment) {
        need('appointments.manage');
        appointment = makeAppointment(
          { ...v.appointment, patientId: patient.id, source: 'web' },
          { inquiryId: i.id },
        );
        db.appointments.push(appointment);
      }
    } catch (e) {
      // One transaction: undo the new patient.
      if (created) db.patients = db.patients.filter((p) => p.id !== patient.id);
      return Promise.reject(e);
    }
    Object.assign(i, {
      status: appointment ? 'booked' : 'contacted',
      patientId: patient.id,
      appointmentId: appointment?.id ?? null,
    });
    return latency({
      patient: { id: patient.id, fullName: patient.fullName, phone: patient.phone, created },
      appointment,
    });
  },

  // --- patients ---------------------------------------------------------------------------------
  async listPatients(q = '', opts: { pending?: boolean } = {}): Promise<PatientSummary[]> {
    const s = need('patients.view');
    if (opts.pending) need('patients.manage', 'all');
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, '');
    return latency(
      db.patients
        .filter((p) => visiblePatient(s, p.id))
        .filter(
          (p) =>
            !needle ||
            p.fullName.toLowerCase().includes(needle) ||
            (digits.length >= 3 && p.phone.includes(digits)),
        )
        .map(summary)
        .filter((p) => !opts.pending || (p.pendingPaise ?? 0) > 0)
        .sort((a, b) => (b.lastVisit ?? b.createdAt).localeCompare(a.lastVisit ?? a.createdAt)),
    );
  },

  async createPatient(v: NewPatient): Promise<Patient> {
    need('patients.manage');
    if (db.patients.some((p) => samePhone(p.phone, v.phone)))
      return fail(409, 'Another patient already has this phone.', 'phone_in_use');
    const p: Patient = {
      fullName: v.fullName,
      phone: v.phone,
      email: v.email ?? null,
      dateOfBirth: v.dateOfBirth ?? null,
      age: v.age ?? null,
      gender: v.gender ?? 'unspecified',
      address: v.address ?? null,
      referralSource: v.referralSource ?? null,
      referralNote: v.referralNote ?? null,
      chiefComplaint: v.chiefComplaint ?? null,
      branchId: v.branchId ?? null,
      plannedSessions: v.plannedSessions ?? null,
      id: nextId('pt'),
      createdAt: new Date().toISOString(),
    };
    db.patients.push(p);
    return latency(p);
  },

  async updatePatient(id: string, v: UpdatePatient): Promise<Patient> {
    const s = need('patients.manage');
    const p = db.patients.find((x) => x.id === id);
    if (!p || !visiblePatient(s, id)) return fail(404, 'Patient not found.', 'not_found');
    if (v.phone && db.patients.some((x) => x.id !== id && samePhone(x.phone, v.phone!)))
      return fail(409, 'Another patient already has this phone.', 'phone_in_use');
    const plan = v.plannedSessions;
    if (plan != null && (!Number.isInteger(plan) || plan < 1 || plan > 200))
      return fail(400, 'Plan between 1 and 200 sessions.', 'bad_request');
    Object.assign(p, v);
    return latency(p);
  },

  async getPatient(id: string): Promise<PatientProfile> {
    const s = need('patients.view');
    const p = db.patients.find((x) => x.id === id);
    if (!p || !visiblePatient(s, id)) return fail(404, 'Patient not found.', 'not_found');
    const numbers = new Map(
      db.appointments
        .filter((a) => a.patientId === id && a.status === 'completed')
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .map((a, i) => [a.id, i + 1]),
    );
    const dues = seesDues() ? visitDues(id) : {};
    return latency({
      patient: summary(p),
      appointments: db.appointments
        .filter((a) => a.patientId === id)
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
        .map((a) => ({
          ...a,
          sessionNo: numbers.get(a.id) ?? null,
          paymentStatus: dues[a.id]?.status ?? null,
          paidPaise: dues[a.id]?.paid ?? null,
        })),
      payments: db.payments
        .filter((x) => x.patientId === id)
        .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
      packages: db.packages
        .filter((k) => k.patientId === id)
        .sort((a, b) => b.soldOn.localeCompare(a.soldOn))
        .map(packageView),
    });
  },

  async listNotes(patientId: string): Promise<PatientNote[]> {
    const s = need('patients.clinical');
    if (!visiblePatient(s, patientId)) return fail(404, 'Patient not found.', 'not_found');
    return latency(
      db.notes
        .filter((n) => n.patientId === patientId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  },

  async createNote(patientId: string, v: NewPatientNote): Promise<PatientNote> {
    const s = need('patients.clinical');
    if (!visiblePatient(s, patientId)) return fail(404, 'Patient not found.', 'not_found');
    if (!v.body.trim()) return fail(400, 'Write the note first.', 'bad_request');
    const key = mockUserKey();
    const n: PatientNote = {
      kind: v.kind,
      appointmentId: v.appointmentId ?? null,
      body: v.body.trim(),
      id: nextId('note'),
      patientId,
      authorId: me() ?? key,
      authorName: PEOPLE[key]?.fullName ?? key,
      createdAt: new Date().toISOString(),
    };
    db.notes.push(n);
    return latency(n);
  },

  async sellPackage(patientId: string, v: NewPackage): Promise<Package> {
    need('patients.manage');
    need('finance.entry.create');
    const paid = v.paidPaise ?? (v.mode ? v.pricePaise : 0);
    if (paid > v.pricePaise)
      return fail(400, 'Paid now can’t be more than the price', 'bad_request');
    if (paid > 0 && !v.mode) return fail(400, 'Choose how the payment was made', 'bad_request');
    const pay =
      paid > 0 && v.mode
        ? recordIncome(
            patientId,
            { amountPaise: paid, mode: v.mode, kind: 'package', branchId: v.branchId },
            v.name,
          )
        : null;
    const k: StoredPackage = {
      id: nextId('pk'),
      patientId,
      name: v.name,
      sessionsTotal: v.sessionsTotal,
      sessionsUsed: 0,
      pricePaise: v.pricePaise,
      soldOn: todayIso(),
      transactionId: pay?.id ?? null,
      createdAt: new Date().toISOString(),
    };
    db.packages.push(k);
    return latency(packageView(k));
  },

  async recordPayment(patientId: string, v: NewPayment): Promise<Payment> {
    need('patients.manage');
    need('finance.entry.create');
    return latency(recordIncome(patientId, v));
  },

  // --- bills (L17, D-056) ------------------------------------------------------------------------
  async getBillDraft(
    patientId: string,
    q: { from?: string; to?: string } = {},
  ): Promise<BillDraft> {
    bills();
    const all = billable(patientId);
    const fallback = defaultPeriod(all);
    const from = q.from ?? fallback?.from ?? null;
    const to = q.to ?? fallback?.to ?? null;
    const visits = from && to ? inPeriod(all, from, to) : [];
    const diagnosis =
      db.notes
        .filter((n) => n.patientId === patientId && n.kind === 'diagnosis')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.body ?? null;
    return latency({
      from,
      to,
      lines: visits.map((v) => ({
        appointmentId: v.appointmentId,
        visitDate: v.visitDate,
        description: billLabel(v),
        amountPaise: v.amountPaise,
        packageId: v.packageId,
        therapistId: v.therapistId,
        paid: v.paid,
      })),
      totalPaise: visits.reduce((n, v) => n + v.amountPaise, 0),
      unpaidVisits: visits.filter((v) => !v.paid).length,
      unbilledVisits: all.filter((v) => !v.billNumber).length,
      therapistId: mainTherapist(visits),
      diagnosis,
      purpose: db.billSettings.certificatePurpose,
      nextNumber: billSettingsView().nextLabel,
    });
  },

  async issueBill(patientId: string, v: NewBill): Promise<Bill> {
    bills();
    if (v.from > v.to) return fail(400, 'The period ends before it starts', 'bad_request');
    const visits = inPeriod(billable(patientId), v.from, v.to);
    if (!visits.length)
      return fail(409, 'No charged, unbilled visits in this period', 'no_billable_visits');
    const unpaid = visits.filter((x) => !x.paid).length;
    if (unpaid)
      return fail(
        409,
        `${unpaid} visit${unpaid === 1 ? ' is' : 's are'} not paid yet; collect first or end the period earlier`,
        'visits_unpaid',
      );
    const member = mockMembers().find((m) => m.id === v.therapistId);
    const year = billYear();
    const seq = db.billNext[year] ?? 1;
    db.billNext[year] = seq + 1;
    const id = nextId('bill');
    const bill: Bill = {
      id,
      patientId,
      number: billNumber(year, seq),
      issuedOn: todayIso(),
      periodFrom: visits[0]!.visitDate,
      periodTo: visits.at(-1)!.visitDate,
      therapistId: v.therapistId,
      providerName: member?.billName || member?.displayName || member?.fullName || 'Therapist',
      diagnosis: v.diagnosis || null,
      includeCertificate: v.includeCertificate ?? true,
      purpose:
        (v.includeCertificate ?? true) ? v.purpose || db.billSettings.certificatePurpose : null,
      totalPaise: visits.reduce((n, x) => n + x.amountPaise, 0),
      sessions: visits.length,
      voidedAt: null,
      voidReason: null,
      createdAt: new Date().toISOString(),
      verifyUrl: `${location.origin}/verify/tok-${id}-0123456789abcdef`,
      lines: visits.map((x) => ({
        appointmentId: x.appointmentId,
        visitDate: x.visitDate,
        description: billLabel(x),
        amountPaise: x.amountPaise,
        packageId: x.packageId,
      })),
    };
    db.bills.push(bill);
    return latency(bill);
  },

  async listBills(patientId: string): Promise<Bill[]> {
    bills();
    return latency(
      db.bills
        .filter((b) => b.patientId === patientId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  },

  async voidBill(id: string, reason: string): Promise<Bill> {
    bills();
    const b = db.bills.find((x) => x.id === id);
    if (!b) return fail(404, 'Bill not found', 'not_found');
    if (b.voidedAt) return fail(409, 'This bill is already void', 'bill_voided');
    b.voidedAt = new Date().toISOString();
    b.voidReason = reason.trim();
    return latency(b);
  },

  async downloadBill(bill: Pick<Bill, 'id' | 'number'>): Promise<ReportFile> {
    bills();
    return latency({
      blob: new Blob(['%PDF-1.7 mock'], { type: 'application/pdf' }),
      filename: `${bill.number.replace(/\//g, '-')}.pdf`,
    });
  },

  async getBillSettings(): Promise<BillSettings> {
    need('settings.billing.manage');
    return latency(billSettingsView());
  },

  async updateBillSettings(v: UpdateBillSettings): Promise<BillSettings> {
    need('settings.billing.manage');
    const { nextNumber, ...rest } = v;
    for (const [k, x] of Object.entries(rest))
      if (x !== undefined)
        (db.billSettings as Record<string, unknown>)[k] =
          typeof x === 'string' ? x.trim() || null : x;
    if (nextNumber !== undefined) {
      const used = db.bills
        .filter((b) => b.issuedOn.startsWith(String(billYear())))
        .map((b) => Number(b.number.split('/').pop()));
      const max = Math.max(0, ...used);
      if (nextNumber <= max)
        return fail(
          409,
          `Bills up to number ${max} already exist this year; pick ${max + 1} or higher`,
          'number_used',
        );
      db.billNext[billYear()] = nextNumber;
    }
    return latency(billSettingsView());
  },

  async uploadBillLogo(_file: Blob): Promise<BillSettings> {
    need('settings.billing.manage');
    db.billSettings.hasLogo = true;
    return latency(billSettingsView());
  },

  async deleteBillLogo(): Promise<BillSettings> {
    need('settings.billing.manage');
    db.billSettings.hasLogo = false;
    return latency(billSettingsView());
  },

  async getBillLogoUrl(): Promise<string> {
    need('settings.billing.manage');
    if (!db.billSettings.hasLogo) return fail(404, 'No logo yet', 'not_found');
    return latency('/atp-logo.svg');
  },

  async getPublicBill(token: string): Promise<PublicBill> {
    const b = db.bills.find((x) => billToken(x) === token);
    if (!b) return fail(404, 'Bill not found', 'not_found');
    const p = db.patients.find((x) => x.id === b.patientId)!;
    return latency({
      clinicName: db.billSettings.headerName ?? 'ATP Rehab',
      number: b.number,
      issuedOn: b.issuedOn,
      patientInitials: p.fullName
        .split(/\s+/)
        .slice(0, 3)
        .map((w) => `${w[0]!.toUpperCase()}.`)
        .join(' '),
      sessions: b.sessions,
      periodFrom: b.periodFrom,
      periodTo: b.periodTo,
      totalPaise: b.totalPaise,
      status: b.voidedAt ? 'void' : 'valid',
    });
  },

  // --- new-request notifications ---------------------------------------------------------------
  async getPushKey(): Promise<string | null> {
    return latency('BMockVapidPublicKey_0123456789-abcdefghijklmnopqrstuvwxyzABCDEFGHIJ');
  },
  async savePushSubscription(v: PushSubscriptionBody): Promise<void> {
    mockRole();
    db.push.add(v.endpoint);
    return latency(undefined);
  },
  async deletePushSubscription(endpoint: string): Promise<void> {
    db.push.delete(endpoint);
    return latency(undefined);
  },

  // --- users & roles: core's in-memory RBAC, shared with mockMembers() above -------------------
  listPermissions: mockL2.listPermissions,
  listRoles: mockL2.listRoles,
  createRole: mockL2.createRole,
  updateRolePermissions: mockL2.updateRolePermissions,
  listMembers: mockL2.listMembers,
  setMemberActive: mockL2.setMemberActive,
  updateMember: mockL2.updateMember,
  listInvites: mockL2.listInvites,
  createInvite: mockL2.createInvite,
  revokeInvite: mockL2.revokeInvite,
};

const shortOf = (fullName: string) => {
  const parts = fullName.split(' ');
  return parts[0] === 'Dr.' ? `Dr. ${parts[1] ?? ''}` : (parts[0] ?? fullName);
};
