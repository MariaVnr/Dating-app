import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminComplaintsQuery, AdminUsersQuery, BlockUserDto } from '@dating/shared';
import {
  blockUser,
  getAdminComplaint,
  getAdminComplaints,
  getAdminUser,
  getAdminUsers,
  getPendingCount,
  rejectComplaint,
  unblockUser,
} from '../api/admin';

/**
 * Спільний префікс ключів адмінки. Будь-яке рішення модератора (відхилити, заблокувати,
 * розблокувати) змінює одразу кілька екранів: списки, деталі, лічильники й бейдж у меню,
 * тож після нього оновлюємо все, що починається з ['admin'].
 */
export const ADMIN_KEY = ['admin'];

export function useAdminComplaints(query: AdminComplaintsQuery) {
  return useQuery({
    queryKey: [...ADMIN_KEY, 'complaints', query],
    queryFn: () => getAdminComplaints(query),
    placeholderData: keepPreviousData, // при зміні фільтра стара таблиця лишається до відповіді
  });
}

export function useAdminComplaint(complaintId: string | null) {
  return useQuery({
    queryKey: [...ADMIN_KEY, 'complaint', complaintId],
    queryFn: () => getAdminComplaint(complaintId!),
    enabled: complaintId !== null,
  });
}

export function usePendingCount() {
  return useQuery({ queryKey: [...ADMIN_KEY, 'pending'], queryFn: getPendingCount });
}

export function useAdminUsers(query: AdminUsersQuery) {
  return useQuery({
    queryKey: [...ADMIN_KEY, 'users', query],
    queryFn: () => getAdminUsers(query),
    placeholderData: keepPreviousData,
  });
}

export function useAdminUser(userId: string) {
  return useQuery({
    queryKey: [...ADMIN_KEY, 'user', userId],
    queryFn: () => getAdminUser(userId),
  });
}

/** onSettled, а не onSuccess: і після 409 (уже розглянуто іншим модератором) екран має оновитись. */
function useInvalidateAdmin() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
}

export function useRejectComplaint() {
  const invalidate = useInvalidateAdmin();
  return useMutation({ mutationFn: rejectComplaint, onSettled: invalidate });
}

export function useBlockUser() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ userId, dto }: { userId: string; dto: BlockUserDto }) => blockUser(userId, dto),
    onSettled: invalidate,
  });
}

export function useUnblockUser() {
  const invalidate = useInvalidateAdmin();
  return useMutation({ mutationFn: unblockUser, onSettled: invalidate });
}
