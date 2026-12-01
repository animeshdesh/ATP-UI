import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp, signInAs } from '@/test/render';
import { setOnline } from '@/test/network';

// F13 (D-059): Undo after quick-add, dashboard category rows open filtered Entries.

async function quickAdd(user: ReturnType<typeof renderApp>['user'], amount: string) {
  await user.click(screen.getAllByRole('button', { name: /add entry/i })[0]!);
  const sheet = await screen.findByRole('dialog', { name: 'New entry' });
  await user.type(within(sheet).getByLabelText('Amount'), amount);
  await user.click(await within(sheet).findByRole('button', { name: 'Utilities' }));
  await user.click(within(sheet).getByRole('button', { name: 'Description, receipt photo' }));
  await user.type(within(sheet).getByLabelText('Description (optional)'), 'Undo me');
  await user.click(within(sheet).getByRole('button', { name: `Save ₹${amount} · Utilities` }));
}

describe('quick-add undo', () => {
  it('removes a saved entry from the toast', async () => {
    await signInAs('owner');
    const { user } = renderApp('/transactions');
    await screen.findByText('Kinesio tape, 6 rolls');
    await quickAdd(user, '275');

    expect(await screen.findByText(/Saved ₹275 · Utilities · \d+s/)).toBeInTheDocument();
    expect(await screen.findByText('Undo me')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect(await screen.findByText('Removed ₹275 · Utilities')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Undo me')).not.toBeInTheDocument());
  });

  it('drops an entry still waiting to sync', async () => {
    await signInAs('owner');
    const { user } = renderApp('/transactions');
    await screen.findByText('Kinesio tape, 6 rolls');
    act(() => setOnline(false, true));
    await quickAdd(user, '90');

    expect(await screen.findByText(/Saved offline · ₹90 · Utilities/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Waiting to sync' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect(await screen.findByText('Removed ₹90 · Utilities')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Waiting to sync' })).not.toBeInTheDocument(),
    );
    act(() => setOnline(true, true));
  });
});

describe('dashboard category rows', () => {
  it('open Entries filtered to that category', async () => {
    await signInAs('owner');
    const { user, router } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: /^Rent, ₹[\d,]+: open entries$/ }));

    expect(router.state.location.pathname).toBe('/transactions');
    const category = await screen.findByRole('combobox', { name: 'Category' });
    await waitFor(() =>
      expect((category as HTMLSelectElement).selectedOptions[0]?.textContent).toBe('Rent'),
    );
    expect(router.state.location.search).toMatch(/^\?category=/);

    await user.selectOptions(category, '');
    expect(router.state.location.search).toBe('');
  });
});

describe('dashboard sparklines', () => {
  it('draws income, expense and net per day from the daily series', async () => {
    await signInAs('owner');
    renderApp('/');
    expect(await screen.findByRole('img', { name: 'Income per day' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Expense per day' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Net per day' })).toBeInTheDocument();
  });
});
