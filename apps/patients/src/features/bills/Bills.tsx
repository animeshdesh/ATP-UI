import { useState } from 'react';
import { Ban, Check, Download, FileText, Share2 } from 'lucide-react';
import { canShareFiles, download, inr, shareOrDownload } from '@atp/core';
import {
  Button,
  Dialog,
  Field,
  IconButton,
  Input,
  Loading,
  Sheet,
  Tag,
  cn,
  useToast,
} from '@atp/ui';
import { api } from '@/api';
import { useBillDraft, useBills, useIssueBill, useTherapists, useVoidBill } from '@/api/queries';
import type { Bill, BillDraft } from '@/domain/types';
import { dayMonth } from '@/lib/time';
import { Chip, Kicker } from '@/features/calendar/common';

// Bills (L17, D-056): statements of paid visits, for insurance and records. Owner and Front desk
// (patients.manage at scope all, like dues).

const dateInput =
  'min-h-12 w-full rounded-none border-2 border-ink bg-white px-3 text-base tabular';

/** "21 Sep – 2 Oct" (one date when the period is a single day). */
const period = (from: string, to: string) =>
  from === to ? dayMonth(from) : `${dayMonth(from)} – ${dayMonth(to)}`;

/** Statement lines as printed: a package's sessions together, other visits by label and fee. */
function groups(lines: BillDraft['lines']) {
  const out = new Map<string, { label: string; qty: number; totalPaise: number }>();
  for (const l of lines) {
    const key = l.packageId
      ? `p:${l.packageId}:${l.description}`
      : `f:${l.amountPaise}:${l.description}`;
    const g = out.get(key) ?? { label: l.description, qty: 0, totalPaise: 0 };
    g.qty += 1;
    g.totalPaise += l.amountPaise;
    out.set(key, g);
  }
  return [...out.values()];
}

/** Share sheet on phones (WhatsApp, email), else a download. */
async function shareBill(bill: Pick<Bill, 'id' | 'number'>, how: 'share' | 'download') {
  const file = await api.downloadBill(bill);
  if (how === 'download') download(file);
  else await shareOrDownload(file, `Bill ${bill.number}`);
}

export function BillsSection({
  patientId,
  patientName,
  onNew,
}: {
  patientId: string;
  patientName: string;
  onNew: () => void;
}) {
  const toast = useToast();
  const list = useBills(patientId);
  const [voiding, setVoiding] = useState<Bill | null>(null);
  const shareable = canShareFiles();

  const send = async (b: Bill) => {
    try {
      await shareBill(b, shareable ? 'share' : 'download');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not get the bill.', { danger: true });
    }
  };

  return (
    <section aria-label="Bills" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-base">Bills</h4>
        <Button size="sm" icon={FileText} onClick={onNew}>
          New bill
        </Button>
      </div>
      {list.isPending ? (
        <Loading label="Loading bills" />
      ) : list.data?.length ? (
        <div className="flex flex-col border-2 border-ink bg-white">
          {list.data.map((b) => (
            <div
              key={b.id}
              className="flex items-center gap-2 border-b border-rule py-1.5 pr-1.5 pl-3.5 last:border-b-0"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-semibold">
                  <span className={cn(b.voidedAt && 'line-through')}>{b.number}</span>
                  {b.voidedAt && <Tag tone="danger">Void</Tag>}
                </span>
                <span className="block truncate text-xs text-neutral-700">
                  {period(b.periodFrom, b.periodTo)} · {b.sessions} session
                  {b.sessions === 1 ? '' : 's'} · {b.providerName}
                  {b.voidReason && ` · ${b.voidReason}`}
                </span>
              </span>
              <span className="font-extrabold tabular">{inr(b.totalPaise)}</span>
              <IconButton
                icon={shareable ? Share2 : Download}
                label={`${shareable ? 'Share' : 'Download'} ${b.number}`}
                onClick={() => void send(b)}
              />
              {!b.voidedAt && (
                <IconButton icon={Ban} label={`Void ${b.number}`} onClick={() => setVoiding(b)} />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-sm text-neutral-700">
          No bills yet. A bill covers paid visits in a period, for {patientName}'s insurance or
          records.
        </div>
      )}
      <VoidBillDialog patientId={patientId} bill={voiding} onClose={() => setVoiding(null)} />
    </section>
  );
}

function VoidBillDialog({
  patientId,
  bill,
  onClose,
}: {
  patientId: string;
  bill: Bill | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const voidBill = useVoidBill(patientId);
  const [reason, setReason] = useState('');
  const close = () => {
    setReason('');
    onClose();
  };
  const save = async () => {
    if (!bill || !reason.trim()) return;
    try {
      await voidBill.mutateAsync({ id: bill.id, reason: reason.trim() });
      toast(`${bill.number} is void; its visits can go on a new bill`);
      close();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not void.', { danger: true });
    }
  };
  return (
    <Dialog
      open={!!bill}
      onClose={close}
      title={`Void ${bill?.number ?? ''}`}
      actions={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            icon={Ban}
            disabled={!reason.trim() || voidBill.isPending}
            onClick={save}
          >
            Void bill
          </Button>
        </>
      }
    >
      <div className="text-sm">
        The bill stays on record marked VOID, and its QR check shows it as void. Its visits can then
        go on a new bill.
      </div>
      <Field label="Reason">
        {(id) => (
          <Input
            id={id}
            value={reason}
            maxLength={200}
            placeholder="e.g. Wrong period"
            onChange={(e) => setReason(e.target.value)}
          />
        )}
      </Field>
    </Dialog>
  );
}

/**
 * New bill: paid visits in a period (D-056). Unpaid visits block it; the default period ends at
 * the last paid visit.
 */
export function NewBillSheet({
  patientId,
  patientName,
  onCollect,
  onClose,
}: {
  patientId: string;
  patientName: string;
  onCollect: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const therapists = useTherapists();
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const draft = useBillDraft(patientId, range);
  const issue = useIssueBill(patientId);
  const [therapistId, setTherapistId] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<string | null>(null);
  const [certificate, setCertificate] = useState(true);
  const [purpose, setPurpose] = useState<string | null>(null);
  const [issued, setIssued] = useState<Bill | null>(null);

  const d = draft.data;
  const from = range.from ?? d?.from ?? '';
  const to = range.to ?? d?.to ?? '';
  const provider = therapistId ?? d?.therapistId ?? null;
  const unpaid = d?.unpaidVisits ?? 0;
  // No default period: every unbilled visit is unpaid (payments settle the oldest first).
  const onlyUnpaid = !!d && !d.from && d.unbilledVisits > 0 && !range.from;
  const ready = !!d && d.lines.length > 0 && unpaid === 0 && !!provider && from <= to;

  const save = async () => {
    if (!ready || !provider) return;
    try {
      const bill = await issue.mutateAsync({
        from,
        to,
        therapistId: provider,
        diagnosis: (diagnosis ?? d.diagnosis ?? '').trim() || null,
        includeCertificate: certificate,
        purpose: certificate ? (purpose ?? d.purpose).trim() || null : null,
      });
      setIssued(bill);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not issue the bill.', { danger: true });
    }
  };

  const send = async (how: 'share' | 'download') => {
    if (!issued) return;
    try {
      await shareBill(issued, how);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not get the bill.', { danger: true });
    }
  };

  if (issued)
    return (
      <Sheet
        open
        onClose={onClose}
        title={`Bill ${issued.number}`}
        subtitle={patientName}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" icon={Download} onClick={() => void send('download')}>
              Download
            </Button>
            <Button variant="primary" size="lg" icon={Share2} onClick={() => void send('share')}>
              Share PDF
            </Button>
          </div>
        }
      >
        <div
          role="status"
          className="flex flex-col gap-0.5 border-2 border-ink bg-white px-3 py-2.5"
        >
          <span className="kicker">Issued · {period(issued.periodFrom, issued.periodTo)}</span>
          <span className="text-[28px] font-extrabold tabular">{inr(issued.totalPaise)}</span>
          <span className="text-sm text-neutral-700">
            {issued.sessions} session{issued.sessions === 1 ? '' : 's'} · {issued.providerName}
          </span>
        </div>
        <div className="text-[13px] text-neutral-700">
          Share PDF opens your phone's share sheet (WhatsApp, email). The QR code on the bill lets
          anyone check it with the clinic.
        </div>
      </Sheet>
    );

  return (
    <Sheet
      open
      onClose={onClose}
      title="New bill"
      subtitle={patientName}
      footer={
        <Button
          variant="primary"
          size="lg"
          icon={Check}
          disabled={!ready || issue.isPending}
          onClick={save}
        >
          Issue bill{d && d.totalPaise > 0 ? ` · ${inr(d.totalPaise)}` : ''}
        </Button>
      }
    >
      {draft.isPending ? (
        <Loading label="Loading visits" />
      ) : draft.isError || !d ? (
        <div role="alert" className="text-sm font-semibold text-danger-fg">
          Could not load the visits. Try again.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1.5">
              <Kicker>From</Kicker>
              <input
                type="date"
                aria-label="From"
                className={dateInput}
                value={from}
                max={to || undefined}
                onChange={(e) => setRange({ from: e.target.value, to })}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <Kicker>To</Kicker>
              <input
                type="date"
                aria-label="To"
                className={dateInput}
                value={to}
                min={from || undefined}
                onChange={(e) => setRange({ from, to: e.target.value })}
              />
            </label>
          </div>

          {(unpaid > 0 || onlyUnpaid) && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-3 border-2 border-warn-fg bg-warn-bg px-3.5 py-3 text-warn-fg"
            >
              <span className="flex-1 text-sm font-semibold">
                {onlyUnpaid
                  ? 'The visits not on a bill yet are unpaid. Bills are issued only after payment.'
                  : `${unpaid} visit${unpaid === 1 ? ' is' : 's are'} not paid yet. Bills are issued only after payment: collect first, or end the period earlier.`}
              </span>
              <Button size="sm" variant="outline" onClick={onCollect}>
                Collect pending
              </Button>
            </div>
          )}

          {d.lines.length ? (
            <div className="flex flex-col border-2 border-ink bg-white">
              {groups(d.lines).map((g) => (
                <div
                  key={`${g.label}-${g.totalPaise}`}
                  className="flex items-center gap-3 border-b border-rule px-3.5 py-2.5"
                >
                  <span className="min-w-0 flex-1 font-semibold">
                    {g.qty} × {g.label}
                  </span>
                  <span className="tabular">{inr(g.totalPaise)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="kicker">Total · next no. {d.nextNumber}</span>
                <span className="text-lg font-extrabold tabular">{inr(d.totalPaise)}</span>
              </div>
            </div>
          ) : onlyUnpaid ? null : (
            <div className="text-sm text-neutral-700">
              {d.unbilledVisits > 0
                ? 'No unbilled visits in this period.'
                : 'Nothing to bill: every charged visit is already on a bill.'}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Kicker>Provider (signs the bill)</Kicker>
            <div className="flex flex-wrap gap-1.5">
              {(therapists.data ?? [])
                .filter((t) => t.takesAppointments || t.memberId === provider)
                .map((t) => (
                  <Chip
                    key={t.memberId}
                    active={t.memberId === provider}
                    onClick={() => setTherapistId(t.memberId)}
                  >
                    {t.fullName}
                  </Chip>
                ))}
            </div>
          </div>

          <Field label="Clinical diagnosis" hint="Printed on the bill and the certificate.">
            {(id) => (
              <textarea
                id={id}
                rows={2}
                maxLength={300}
                className="w-full rounded-none border-2 border-ink bg-white px-3 py-2 text-base"
                value={diagnosis ?? d.diagnosis ?? ''}
                onChange={(e) => setDiagnosis(e.target.value)}
              />
            )}
          </Field>

          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              className="size-5 accent-ink"
              checked={certificate}
              onChange={(e) => setCertificate(e.target.checked)}
            />
            Add certificate of treatment
          </label>
          {certificate && (
            <Field label="Certificate purpose">
              {(id) => (
                <Input
                  id={id}
                  maxLength={200}
                  value={purpose ?? d.purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                />
              )}
            </Field>
          )}
          <div className="text-[13px] text-neutral-700">
            A bill can't be edited once issued; void it and issue a new one instead. It is not a
            money entry: reports don't change.
          </div>
        </>
      )}
    </Sheet>
  );
}
