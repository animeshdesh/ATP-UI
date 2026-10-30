import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { api } from '@/api';
import { renderApp, signInAs } from '@/test/render';

// Bills for paid visits (L17, D-056). Sunita's home visit today was left on "pay later" (seed).
describe('bills', () => {
  it('asks to collect first, then issues a bill for the paid visit', async () => {
    await signInAs('frontdesk');
    const { user } = renderApp('/patients/pt-sunita?tab=payments');
    const bills = await screen.findByRole('region', { name: 'Bills' });
    expect(await within(bills).findByText(/No bills yet/)).toBeInTheDocument();
    await user.click(within(bills).getByRole('button', { name: 'New bill' }));

    let sheet = await screen.findByRole('dialog', { name: 'New bill' });
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      'Bills are issued only after payment',
    );
    expect(within(sheet).getByRole('button', { name: /Issue bill/ })).toBeDisabled();
    await user.click(within(sheet).getByRole('button', { name: 'Collect pending' }));

    const pay = await screen.findByRole('dialog', { name: /Collect pending/ });
    await user.click(within(pay).getByRole('button', { name: 'Collect ₹1,200' }));
    await user.click(await screen.findByRole('button', { name: 'Issue bill' }));

    sheet = await screen.findByRole('dialog', { name: 'New bill' });
    expect(
      await within(sheet).findByText('1 × Physiotherapy home visit session'),
    ).toBeInTheDocument();
    expect(within(sheet).getByText(/next no\. PD\/26\/001/)).toBeInTheDocument();
    expect(
      within(sheet).getByRole('checkbox', { name: 'Add certificate of treatment' }),
    ).toBeChecked();
    expect(within(sheet).getByLabelText('Certificate purpose')).toHaveValue('For Insurance claim');
    await user.type(within(sheet).getByLabelText('Clinical diagnosis'), 'Post TKR rehab');
    await user.click(within(sheet).getByRole('button', { name: 'Issue bill · ₹1,200' }));

    const done = await screen.findByRole('dialog', { name: 'Bill PD/26/001' });
    expect(within(done).getByRole('status')).toHaveTextContent('₹1,200');
    expect(within(done).getByRole('button', { name: 'Share PDF' })).toBeInTheDocument();
    await user.click(within(done).getAllByRole('button', { name: 'Close' }).at(-1)!);

    expect(await within(bills).findByText('PD/26/001')).toBeInTheDocument();
    expect(within(bills).getByText(/1 session/)).toBeInTheDocument();
  });

  it('voids a bill with a reason; its visit can go on a new bill', async () => {
    await signInAs('owner');
    await api.recordPayment('pt-sunita', {
      amountPaise: 120000,
      mode: 'upi',
      kind: 'home_visit',
      branchId: 'br-kvn',
    });
    const draft = await api.getBillDraft('pt-sunita');
    const bill = await api.issueBill('pt-sunita', {
      from: draft.from!,
      to: draft.to!,
      therapistId: draft.therapistId!,
      includeCertificate: false,
    });

    const { user } = renderApp('/patients/pt-sunita?tab=payments');
    const bills = await screen.findByRole('region', { name: 'Bills' });
    await user.click(await within(bills).findByRole('button', { name: `Void ${bill.number}` }));
    const dialog = await screen.findByRole('dialog', { name: `Void ${bill.number}` });
    expect(within(dialog).getByRole('button', { name: 'Void bill' })).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Reason'), 'Wrong period');
    await user.click(within(dialog).getByRole('button', { name: 'Void bill' }));

    expect(await within(bills).findByText('Void')).toBeInTheDocument();
    expect(within(bills).getByText(/Wrong period/)).toBeInTheDocument();
    expect((await api.getBillDraft('pt-sunita')).lines).toHaveLength(1);
  });

  it('refuses to undo a visit that is on a bill', async () => {
    await signInAs('owner');
    await api.recordPayment('pt-sunita', {
      amountPaise: 120000,
      mode: 'cash',
      kind: 'home_visit',
      branchId: 'br-kvn',
    });
    const d = await api.getBillDraft('pt-sunita');
    await api.issueBill('pt-sunita', {
      from: d.from!,
      to: d.to!,
      therapistId: d.therapistId!,
      includeCertificate: true,
    });
    await expect(
      api.setAppointmentStatus(d.lines[0]!.appointmentId, { status: 'confirmed' }),
    ).rejects.toMatchObject({ code: 'visit_billed' });
  });

  it('keeps bills away from therapists', async () => {
    await signInAs('therapist');
    renderApp('/patients/pt-priya?tab=payments');
    expect(
      await screen.findByRole('tab', { name: 'Payments', selected: true }),
    ).toBeInTheDocument();
    await screen.findAllByText('Payments');
    expect(screen.queryByRole('region', { name: 'Bills' })).not.toBeInTheDocument();
  });
});

describe('billing settings', () => {
  it('lets the owner continue numbering from the old bills', async () => {
    await signInAs('owner');
    const { user } = renderApp('/settings/billing');
    const next = await screen.findByLabelText('Next number in 2026');
    expect(screen.getByText('PD/26/001')).toBeInTheDocument();
    await user.clear(next);
    await user.type(next, '3');
    expect(screen.getByText('PD/26/003')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Tagline'), 'Physiotherapy clinical services');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Billing settings saved')).toBeInTheDocument();
    expect((await api.getBillSettings()).nextLabel).toBe('PD/26/003');
  });

  it('is for owners only', async () => {
    await signInAs('frontdesk');
    renderApp('/settings/billing');
    expect(await screen.findByText(/don.t have access|No access/i)).toBeInTheDocument();
  });
});

describe('bill check page', () => {
  it('shows a valid bill with initials only, and an unknown link as not found', async () => {
    await signInAs('owner');
    await api.recordPayment('pt-sunita', {
      amountPaise: 120000,
      mode: 'upi',
      kind: 'home_visit',
      branchId: 'br-kvn',
    });
    const d = await api.getBillDraft('pt-sunita');
    const bill = await api.issueBill('pt-sunita', {
      from: d.from!,
      to: d.to!,
      therapistId: d.therapistId!,
      includeCertificate: true,
    });
    const token = bill.verifyUrl.split('/verify/')[1]!;

    const { unmount } = renderApp(`/verify/${token}`);
    expect(await screen.findByText('Valid bill')).toBeInTheDocument();
    expect(screen.getByText(bill.number)).toBeInTheDocument();
    expect(screen.getByText('S. P.')).toBeInTheDocument();
    expect(screen.queryByText(/Sunita/)).not.toBeInTheDocument();
    unmount();

    renderApp('/verify/not-a-real-token-0000000000');
    expect(await screen.findByText('Bill not found')).toBeInTheDocument();
  });
});
