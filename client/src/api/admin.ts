import type {
  AdminComplaintDetails,
  AdminComplaintsPage,
  AdminComplaintsQuery,
  AdminUserDetails,
  AdminUserRow,
  AdminUsersQuery,
  BlockUserDto,
  Paged,
} from '@dating/shared';
import { api, post } from './http';

function queryString(query: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

const id = (value: string) => encodeURIComponent(value);

/** UC-11: список скарг з фільтрами і лічильниками панелі. */
export const getAdminComplaints = (query: AdminComplaintsQuery) =>
  api<AdminComplaintsPage>(`/admin/complaints${queryString(query)}`);

export const getAdminComplaint = (complaintId: string) =>
  api<AdminComplaintDetails>(`/admin/complaints/${id(complaintId)}`);

export const rejectComplaint = (complaintId: string) =>
  post<{ status: 'REJECTED' }>(`/admin/complaints/${id(complaintId)}/reject`);

/** Кількість нових скарг — для бейджа «Скарги» в меню. */
export const getPendingCount = () => api<{ pending: number }>('/admin/stats/pending');

/** UC-18: список користувачів. */
export const getAdminUsers = (query: AdminUsersQuery) =>
  api<Paged<AdminUserRow>>(`/admin/users${queryString(query)}`);

export const getAdminUser = (userId: string) => api<AdminUserDetails>(`/admin/users/${id(userId)}`);

/** UC-12: блокування і розблокування. */
export const blockUser = (userId: string, dto: BlockUserDto) =>
  post<AdminUserDetails>(`/admin/users/${id(userId)}/block`, dto);

export const unblockUser = (userId: string) =>
  post<AdminUserDetails>(`/admin/users/${id(userId)}/unblock`);
