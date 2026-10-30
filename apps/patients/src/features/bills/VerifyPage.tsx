import { CircleAlert, CircleCheck, CircleX } from 'lucide-react';
import { useParams } from 'react-router';
import { inr } from '@atp/core';
import { Loading, cn } from '@atp/ui';
import { usePublicBill } from '@/api/queries';
import { dayMonth } from '@/lib/time';

/** Public page behind a bill's QR code (D-056): valid or void, with minimal details. */
export function VerifyPage() {
  const { token = '' } = useParams();
  const bill = usePublicBill(token);
  const b = bill.data;
  const year = (d: string) => `${dayMonth(d)} ${d.slice(0, 4)}`;

  return (
    <div className="min-h-dvh bg-canvas px-[18px] pt-5 pb-8 lg:px-6 lg:py-12">
      <div className="mx-auto flex max-w-[480px] flex-col gap-5 lg:border-2 lg:border-ink lg:bg-white lg:p-8 lg:shadow-md">
        <div className="flex items-center gap-3.5 border-b-2 border-ink pb-4">
          <img src="/atp-logo.svg" alt="ATP Rehab" className="h-14" />
          <div className="text-base font-extrabold">Bill check</div>
        </div>
        {bill.isPending ? (
          <Loading label="Checking" />
        ) : !b ? (
          <Result tone="bad" icon={CircleAlert} title="Bill not found">
            This link doesn't match any bill. Ask the clinic to confirm it.
          </Result>
        ) : (
          <>
            <Result
              tone={b.status === 'valid' ? 'good' : 'bad'}
              icon={b.status === 'valid' ? CircleCheck : CircleX}
              title={b.status === 'valid' ? 'Valid bill' : 'This bill was voided'}
            >
              {b.status === 'valid'
                ? `Issued by ${b.clinicName}. Compare the details below with the bill you have.`
                : `${b.clinicName} cancelled this bill. Ask the clinic for the bill that replaced it.`}
            </Result>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 border-2 border-ink bg-white px-4 py-3.5 text-sm">
              <dt className="self-center kicker">Statement no.</dt>
              <dd className="font-extrabold">{b.number}</dd>
              <dt className="self-center kicker">Issued</dt>
              <dd>{year(b.issuedOn)}</dd>
              <dt className="self-center kicker">Patient</dt>
              <dd>{b.patientInitials}</dd>
              <dt className="self-center kicker">Sessions</dt>
              <dd>
                {b.sessions} · {dayMonth(b.periodFrom)} – {year(b.periodTo)}
              </dd>
              <dt className="self-center kicker">Total</dt>
              <dd className="text-lg font-extrabold tabular">{inr(b.totalPaise)}</dd>
            </dl>
          </>
        )}
      </div>
    </div>
  );
}

function Result({
  tone,
  icon: Icon,
  title,
  children,
}: {
  tone: 'good' | 'bad';
  icon: typeof CircleCheck;
  title: string;
  children: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex gap-3 border-2 px-3.5 py-3',
        tone === 'good'
          ? 'border-accent-800 bg-accent-100 text-accent-800'
          : 'border-danger-fg bg-danger-bg text-danger-fg',
      )}
    >
      <Icon aria-hidden size={22} className="mt-0.5 flex-none" />
      <div>
        <div className="text-lg font-extrabold">{title}</div>
        <div className="text-sm">{children}</div>
      </div>
    </div>
  );
}
