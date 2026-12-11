import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getNextRecommendation,
  getRecommendationSettings,
  rateProfile,
  updateRecommendationSettings,
} from '../api/recommendations';

const NEXT_KEY = ['recommendations', 'next'];
const SETTINGS_KEY = ['recommendations', 'settings'];

export const useNextRecommendation = () =>
  useQuery({ queryKey: NEXT_KEY, queryFn: getNextRecommendation });

export const useRecommendationSettings = () =>
  useQuery({ queryKey: SETTINGS_KEY, queryFn: getRecommendationSettings });

/**
 * Лайк або пропуск. Після відповіді (і успішної, і з помилкою — напр. 409, якщо анкету вже
 * оцінили в іншій вкладці) перечитуємо /next: сервер уже прибрав оцінену анкету з черги.
 */
export function useRateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: rateProfile,
    onSettled: () => queryClient.invalidateQueries({ queryKey: NEXT_KEY }),
  });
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
