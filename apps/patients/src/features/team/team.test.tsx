import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp, signInAs } from '@/test/render';

// F15/F16 (D-060, D-061) on the in-memory team mock. Anjali = member-5 (therapist).

describe('team and profiles', () => {
  it('lets anyone open a colleague’s profile without contact details or stats', async () => {
    await signInAs('frontdesk');
    const { user } = renderApp('/team');
    await user.click(await screen.findByRole('link', { name: 'Dr. Anjali Deshmukh' }));

    const profile = await screen.findByRole('region', { name: 'Profile' });
    expect(
      within(profile).getByText(/Consulting Physiotherapist · Reg\. no\. MSOTPT/),
    ).toBeInTheDocument();
    const about = screen.getByRole('region', { name: 'About' });
    expect(within(about).getByText('MPT (Ortho)')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Working hours' })).toHaveTextContent(
      '09:00–13:00 Karvenagar',
    );
    expect(screen.queryByRole('region', { name: 'Contact' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Stats' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Compare everyone' })).not.toBeInTheDocument();
  });

  it('shows Owners contact, stats with money, streak and badges', async () => {
    await signInAs('owner');
    renderApp('/team/member-5');
    expect(await screen.findByRole('region', { name: 'Contact' })).toHaveTextContent(
      '+919765422018',
    );
    const stats = await screen.findByRole('region', { name: 'Stats' });
    expect(await within(stats).findByText('Sessions')).toBeInTheDocument();
    expect(within(stats).getByText('Visit fees')).toBeInTheDocument();
    expect(within(stats).getByRole('region', { name: 'Streak' })).toHaveTextContent(/-day streak/);
    const badges = within(stats).getByRole('region', { name: 'Badges' });
    expect(within(badges).getByText('First plan complete')).toBeInTheDocument();
    expect(within(badges).getAllByText(/^Earned /).length).toBeGreaterThan(0);
  });

  it('gives a therapist their own stats without money, and no comparison', async () => {
    await signInAs('therapist');
    renderApp('/team/member-5');
    const stats = await screen.findByRole('region', { name: 'Stats' });
    expect(within(stats).getByText('Your stats')).toBeInTheDocument();
    expect(await within(stats).findByText('Sessions')).toBeInTheDocument();
    expect(within(stats).queryByText('Visit fees')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit profile' })).toHaveAttribute('href', '/account');
  });

  it('compares everyone for Owners only', async () => {
    await signInAs('owner');
    const { user } = renderApp('/team');
    await user.click(await screen.findByRole('link', { name: 'Compare everyone' }));
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('link', { name: /Dr\. Anjali Deshmukh/ })).toBeInTheDocument();
    await user.click(within(table).getByRole('button', { name: 'No-shows' }));
    expect(within(table).getByRole('columnheader', { name: 'No-shows' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });

  it('keeps the comparison from therapists', async () => {
    await signInAs('therapist');
    renderApp('/team/compare');
    expect(await screen.findByText("You don't have access")).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('saves your about section from My profile', async () => {
    await signInAs('therapist');
    const { user } = renderApp('/account');
    const section = await screen.findByRole('region', { name: 'Your profile' });
    const bio = await within(section).findByLabelText('About you');
    await user.clear(bio);
    await user.type(bio, 'Knees, shoulders and runners.');
    const quals = within(section).getByLabelText('Qualifications');
    await user.clear(quals);
    await user.type(quals, 'BPT, MPT (Ortho), Dry needling');
    await user.click(within(section).getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Profile saved')).toBeInTheDocument();

    await user.click(within(section).getByRole('link', { name: /See it as colleagues do/ }));
    const about = await screen.findByRole('region', { name: 'About' });
    await waitFor(() => expect(about).toHaveTextContent('Knees, shoulders and runners.'));
    expect(within(about).getByText('Dry needling')).toBeInTheDocument();
  });
});
