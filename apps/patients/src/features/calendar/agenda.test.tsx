import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp, signInAs } from '@/test/render';

// F14 (D-059): no-show from the agenda card, reason inline, Undo in the toast.

describe('agenda no-show', () => {
  it('marks a no-show with a reason on the card and undoes it', async () => {
    await signInAs('frontdesk');
    const { user } = renderApp('/');
    const noShow = (await screen.findAllByRole('button', { name: 'No-show' }))[0]!;
    await user.click(noShow);

    const ask = await screen.findByRole('group', { name: /^Why no-show\? / });
    const name = ask.getAttribute('aria-label')!.replace('Why no-show? ', '');
    await user.click(within(ask).getByRole('button', { name: 'No response' }));

    expect(await screen.findByText(`Marked no-show · ${name}`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Status reset to confirmed')).toBeInTheDocument();
  });

  it('closes the reasons without saving', async () => {
    await signInAs('frontdesk');
    const { user } = renderApp('/');
    await user.click((await screen.findAllByRole('button', { name: 'No-show' }))[0]!);
    const ask = await screen.findByRole('group', { name: /^Why no-show\? / });
    await user.click(within(ask).getByRole('button', { name: 'Not a no-show' }));
    expect(screen.queryByRole('group', { name: /^Why no-show\? / })).not.toBeInTheDocument();
  });
});
