import type {
  MemberStats,
  MyProfile,
  TeamComparison,
  TeamMember,
  TeamProfile,
  UpdateMyProfile,
} from '../types';
import { authMode } from '../lib/env';
import { http, unwrap } from './client';
import { mockTeam } from './mock/team';

/** Team directory, staff profiles, photos and stats (L22, L23; D-060, D-061). */
const realTeam = {
  list: (): Promise<TeamMember[]> => unwrap(http.GET('/v1/team')),
  get: (memberId: string): Promise<TeamProfile> =>
    unwrap(http.GET('/v1/team/{id}', { params: { path: { id: memberId } } })),
  stats: (memberId: string, range: { from: string; to: string }): Promise<MemberStats> =>
    unwrap(http.GET('/v1/team/{id}/stats', { params: { path: { id: memberId }, query: range } })),
  comparison: (range: { from: string; to: string }): Promise<TeamComparison> =>
    unwrap(http.GET('/v1/team/comparison', { params: { query: range } })),
  updateMyProfile: (patch: UpdateMyProfile): Promise<MyProfile> =>
    unwrap(http.PATCH('/v1/me/profile', { body: patch })),
  uploadPhoto: (file: Blob): Promise<{ photoUrl: string }> =>
    unwrap(
      http.PUT('/v1/me/photo', {
        body: file as unknown as string,
        bodySerializer: (b) => b as unknown as Blob,
        headers: { 'Content-Type': file.type || 'image/jpeg' },
      }),
    ),
  deletePhoto: async (): Promise<void> => {
    await unwrap(http.DELETE('/v1/me/photo'));
  },
};

export const teamApi = authMode === 'supabase' ? realTeam : mockTeam;
