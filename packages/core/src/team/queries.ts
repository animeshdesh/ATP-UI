import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UpdateMyProfile } from '../types';
import { teamApi } from '../api/team';
import { sessionKey } from '../session';
import { addDays, monthStart, todayIso } from '../lib/dates';

export const teamKeys = {
  all: ['team'] as const,
  list: ['team', 'list'] as const,
  member: (id: string) => ['team', 'member', id] as const,
  stats: (id: string, from: string, to: string) => ['team', 'stats', id, from, to] as const,
  comparison: (from: string, to: string) => ['team', 'comparison', from, to] as const,
};

export type StatsPeriod = 'month' | '30d' | '90d';

export const STATS_PERIODS: Array<{ value: StatsPeriod; label: string }> = [
  { value: 'month', label: 'This month' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
];

export function periodRange(p: StatsPeriod, today = todayIso()) {
  if (p === 'month') return { from: monthStart(today), to: today };
  return { from: addDays(today, p === '30d' ? -29 : -89), to: today };
}

export const useTeam = () => useQuery({ queryKey: teamKeys.list, queryFn: teamApi.list });

export const useTeamMember = (id: string) =>
  useQuery({ queryKey: teamKeys.member(id), queryFn: () => teamApi.get(id), enabled: !!id });

export const useMemberStats = (id: string, range: { from: string; to: string }, enabled = true) =>
  useQuery({
    queryKey: teamKeys.stats(id, range.from, range.to),
    queryFn: () => teamApi.stats(id, range),
    enabled: enabled && !!id,
  });

export const useTeamComparison = (range: { from: string; to: string }, enabled = true) =>
  useQuery({
    queryKey: teamKeys.comparison(range.from, range.to),
    queryFn: () => teamApi.comparison(range),
    enabled,
  });

/** Own profile edits and photo: refresh the team views and the session (header avatar). */
export function useMyProfileMutations() {
  const qc = useQueryClient();
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: teamKeys.all }),
      qc.invalidateQueries({ queryKey: sessionKey }),
    ]);
  return {
    update: useMutation({
      mutationFn: (patch: UpdateMyProfile) => teamApi.updateMyProfile(patch),
      onSuccess: refresh,
    }),
    upload: useMutation({
      mutationFn: (file: Blob) => teamApi.uploadPhoto(file),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: () => teamApi.deletePhoto(), onSuccess: refresh }),
  };
}
