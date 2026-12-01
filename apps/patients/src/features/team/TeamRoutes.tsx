import { useParams } from 'react-router';
import { ComparePage, StaffProfilePage, TeamPage, useTeamMember } from '@atp/core';
import { usePageHeader } from '@/app/header';

/** `/team`, `/team/:memberId`, `/team/compare`: shared screens from `@atp/core` (D-060, D-061). */
export function TeamRoute() {
  usePageHeader({ title: 'Team', subtitle: 'Everyone at the clinic' });
  return <TeamPage />;
}

export function StaffProfileRoute() {
  const { memberId = '' } = useParams();
  const { data } = useTeamMember(memberId);
  usePageHeader({
    title: 'Profile',
    subtitle: data ? `Team / ${data.name}` : 'Team',
    mobileTitle: data?.name ?? 'Profile',
    mobileSubtitle: 'Team',
  });
  return <StaffProfilePage />;
}

export function CompareRoute() {
  usePageHeader({ title: 'Compare', subtitle: 'Team / Owners only' });
  return <ComparePage />;
}
