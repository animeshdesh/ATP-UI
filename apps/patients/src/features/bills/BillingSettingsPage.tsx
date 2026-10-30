import { useRef, useState } from 'react';
import { Check, ImageUp, Trash2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ApiError } from '@atp/core';
import { Button, Field, Input, Loading, useToast } from '@atp/ui';
import { api } from '@/api';
import { useBillLogo, useBillSettings, useSaveBillSettings } from '@/api/queries';
import { usePageHeader } from '@/app/header';
import type { BillSettings, LogoType, UpdateBillSettings } from '@/domain/types';
import { Kicker } from '@/features/calendar/common';

const LOGO_TYPES: LogoType[] = ['image/png', 'image/jpeg', 'image/svg+xml'];
const MAX_LOGO_BYTES = 200 * 1024;

type Text = Exclude<keyof UpdateBillSettings, 'nextNumber'>;
const FIELDS: Array<[Text, string, string?, number?]> = [
  ['headerName', 'Name on bills', 'Leave empty to use the clinic name.', 80],
  ['tagline', 'Tagline', 'e.g. Physiotherapy clinical services.', 80],
  ['phone', 'Phone', undefined, 40],
  ['website', 'Website', undefined, 120],
  [
    'registrationNo',
    'Clinic registration no.',
    'Optional; therapists’ numbers are set per user.',
    60,
  ],
  ['labelClinic', 'Line for clinic sessions', undefined, 80],
  ['labelHome', 'Line for home visits', undefined, 80],
  [
    'certificatePurpose',
    'Certificate purpose',
    'Default line on the certificate of treatment.',
    200,
  ],
];

/** Bill header, numbering and labels (L17, D-056). Owners only (`settings.billing.manage`). */
export function BillingSettingsPage() {
  const settings = useBillSettings();
  usePageHeader({ title: 'Billing', subtitle: 'Bill header and numbering · Owner only' });
  if (settings.isPending) return <Loading label="Loading billing settings" />;
  if (settings.isError || !settings.data)
    return <div className="text-sm text-danger-fg">Could not load billing settings.</div>;
  return <SettingsForm key={settings.dataUpdatedAt} s={settings.data} />;
}

function SettingsForm({ s }: { s: BillSettings }) {
  const toast = useToast();
  const save = useSaveBillSettings();
  const [form, setForm] = useState<Partial<Record<Text, string>>>({});
  const [prefix, setPrefix] = useState(s.numberPrefix);
  const [next, setNext] = useState(String(s.nextNumber));
  const [error, setError] = useState('');

  const value = (k: Text) => form[k] ?? (s[k as keyof BillSettings] as string | null) ?? '';
  const nextNo = Number(next);
  const preview = `${prefix || 'PD'}/${String(s.year % 100).padStart(2, '0')}/${String(nextNo || 1).padStart(3, '0')}`;

  const submit = async () => {
    const body: UpdateBillSettings = {};
    for (const [k] of FIELDS) {
      const v = form[k]?.trim();
      if (v === undefined || v === ((s[k as keyof BillSettings] as string | null) ?? '')) continue;
      if (!v && ['labelClinic', 'labelHome', 'certificatePurpose'].includes(k))
        return setError('Line labels and the certificate purpose can’t be empty.');
      (body as Record<string, string | null>)[k] = v || null;
    }
    if (prefix !== s.numberPrefix) {
      if (!/^[A-Z0-9]{1,6}$/.test(prefix))
        return setError('Prefix: 1–6 capital letters or digits.');
      body.numberPrefix = prefix;
    }
    if (nextNo !== s.nextNumber) {
      if (!Number.isInteger(nextNo) || nextNo < 1)
        return setError('Next number must be 1 or more.');
      body.nextNumber = nextNo;
    }
    if (!Object.keys(body).length) return;
    try {
      await save.mutateAsync(body);
      toast('Billing settings saved');
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : 'Could not save.');
    }
  };

  return (
    <div className="flex max-w-[640px] flex-col gap-5">
      <Logo s={s} />
      <section className="flex flex-col gap-3.5">
        <h4 className="text-base">Header and lines</h4>
        {FIELDS.map(([k, label, hint, max]) => (
          <Field key={k} label={label} hint={hint}>
            {(id) => (
              <Input
                id={id}
                maxLength={max}
                value={value(k)}
                placeholder={k === 'headerName' ? s.clinicName : undefined}
                onChange={(e) => {
                  setForm((f) => ({ ...f, [k]: e.target.value }));
                  setError('');
                }}
              />
            )}
          </Field>
        ))}
      </section>
      <section className="flex flex-col gap-3.5">
        <h4 className="text-base">Statement number</h4>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prefix">
            {(id) => (
              <Input
                id={id}
                value={prefix}
                maxLength={6}
                onChange={(e) => {
                  setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                  setError('');
                }}
              />
            )}
          </Field>
          <Field label={`Next number in ${s.year}`}>
            {(id) => (
              <Input
                id={id}
                inputMode="numeric"
                value={next}
                onChange={(e) => {
                  setNext(e.target.value.replace(/\D/g, ''));
                  setError('');
                }}
              />
            )}
          </Field>
        </div>
        <div className="text-[13px] text-neutral-700">
          Next bill: <b className="tabular">{preview}</b>. Numbers restart at 001 each year. To
          continue from earlier bills (e.g. PD/{String(s.year % 100).padStart(2, '0')}/002), set the
          next number once.
        </div>
      </section>
      <div className="text-[13px] text-neutral-700">
        Each therapist’s name on bills, designation and registration number are set in{' '}
        <Link to="/settings/users" className="font-semibold">
          Users &amp; roles
        </Link>
        . Issued bills keep what they were printed with.
      </div>
      {error && (
        <div role="alert" className="text-sm font-semibold text-danger-fg">
          {error}
        </div>
      )}
      <Button
        variant="primary"
        size="lg"
        icon={Check}
        className="self-start"
        disabled={save.isPending}
        onClick={submit}
      >
        Save
      </Button>
    </div>
  );
}

function Logo({ s }: { s: BillSettings }) {
  const toast = useToast();
  const logo = useBillLogo();
  const input = useRef<HTMLInputElement>(null);
  const url = useQuery({
    queryKey: ['bill-logo', s.hasLogo, s.nextLabel],
    queryFn: api.getBillLogoUrl,
    enabled: s.hasLogo,
    staleTime: 4 * 60_000,
  });

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type as LogoType))
      return toast('Logo must be a PNG, JPEG or SVG image', { danger: true });
    if (file.size > MAX_LOGO_BYTES)
      return toast('Logo must be 200 KB or smaller', { danger: true });
    try {
      await logo.mutateAsync(file);
      toast('Logo updated');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not upload.', { danger: true });
    }
  };

  return (
    <section className="flex flex-col gap-2">
      <Kicker>Logo</Kicker>
      <div className="flex flex-wrap items-center gap-3">
        <div className="grid size-20 place-items-center border-2 border-ink bg-white">
          {s.hasLogo && url.data ? (
            <img src={url.data} alt="Bill logo" className="max-h-16 max-w-16 object-contain" />
          ) : (
            <span className="text-xs text-neutral-700">No logo</span>
          )}
        </div>
        <Button icon={ImageUp} disabled={logo.isPending} onClick={() => input.current?.click()}>
          {s.hasLogo ? 'Replace' : 'Upload'}
        </Button>
        {s.hasLogo && (
          <Button
            variant="ghost"
            icon={Trash2}
            disabled={logo.isPending}
            onClick={() => logo.mutate(null)}
          >
            Remove
          </Button>
        )}
        <input
          ref={input}
          type="file"
          accept={LOGO_TYPES.join(',')}
          className="hidden"
          aria-label="Logo file"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <div className="text-[13px] text-neutral-700">PNG, JPEG or SVG, up to 200 KB.</div>
    </section>
  );
}
