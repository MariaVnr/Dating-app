import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createComplaint, getProfileDetails } from '../api/users';
import {
  getNextRecommendation,
  getReceivedLikes,
  getRecommendationSettings,
  rateProfile,
  updateRecommendationSettings,
} from '../api/recommendations';

const NEXT_KEY = ['recommendations', 'next'];
const SETTINGS_KEY = ['recommendations', 'settings'];
const USERS_KEY = ['users'];
export const RECEIVED_LIKES_KEY = ['interactions', 'received'];

export const useNextRecommendation = () =>
  useQuery({ queryKey: NEXT_KEY, queryFn: getNextRecommendation });

export const useRecommendationSettings = () =>
  useQuery({ queryKey: SETTINGS_KEY, queryFn: getRecommendationSettings });

/**
 * UC-14: отримані лайки.
 */
export const useReceivedLikes = (enabled = true) =>
  useQuery({ queryKey: RECEIVED_LIKES_KEY, queryFn: getReceivedLikes, enabled });

/** UC-06: картка профілю /users/:userId. */
export const useProfileDetails = (userId: string) =>
  useQuery({ queryKey: [...USERS_KEY, userId], queryFn: () => getProfileDetails(userId) });

/**
 * Після оцінки або скарги змінюються стрічка (анкету прибрано з черги), картки профілів
 * (myRating, matchId) і отримані лайки (оцінену людину прибрано зі списку).
 */
function useInvalidateAfterRating() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [NEXT_KEY, USERS_KEY, RECEIVED_LIKES_KEY].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}

export function useRateProfile() {
  const invalidate = useInvalidateAfterRating();
  return useMutation({ mutationFn: rateProfile, onSettled: invalidate });
}

/** FR-17: скарга. Сервер записує пропуск, тож оновлюємо те саме, що й після оцінки. */
export function useCreateComplaint() {
  const invalidate = useInvalidateAfterRating();
  return useMutation({ mutationFn: createComplaint, onSettled: invalidate });
}

/** Нові критерії: кладемо відповідь у кеш і перечитуємо /next — черга вже за новими критеріями. */
export function useUpdateRecommendationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateRecommendationSettings,
    onSuccess: (settings) => {
      queryClient.setQueryData(SETTINGS_KEY, settings);
      return queryClient.invalidateQueries({ queryKey: NEXT_KEY });
    },
  });
}
