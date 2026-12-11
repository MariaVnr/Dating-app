import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createProfile,
  deletePhoto,
  deleteProfile,
  getInterests,
  getMyPhotos,
  getMyProfile,
  getMyStats,
  setMainPhoto,
  updateProfile,
  uploadPhoto,
} from '../api/profile';
import { ME_KEY } from './auth';

/**
 * Ключі кешу. Усе про анкету починається з 'profile', тож invalidateQueries({ queryKey: ['profile'] })
 * оновлює і саму анкету, і список фото (TanStack Query порівнює ключі за початком).
 */
export const PROFILE_KEY = ['profile'];
const MY_PROFILE_KEY = ['profile', 'me'];
const MY_PHOTOS_KEY = ['profile', 'photos'];
/** Теж під ['profile']: оновлюється разом з анкетою після збереження й змін у фото. */
const MY_STATS_KEY = ['profile', 'stats'];
const INTERESTS_KEY = ['interests'];

/** Після будь-якої зміни анкети чи фото: перечитати анкету, фото і /auth/me (там hasProfile). */
function useInvalidateProfile() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: PROFILE_KEY }),
      queryClient.invalidateQueries({ queryKey: ME_KEY }),
    ]);
}

/** Словник інтересів змінюється лише seed-скриптом — кешуємо без повторних запитів. */
export const useInterests = () =>
  useQuery({ queryKey: INTERESTS_KEY, queryFn: getInterests, staleTime: Infinity });

export const useMyProfile = () => useQuery({ queryKey: MY_PROFILE_KEY, queryFn: getMyProfile });

export const useMyPhotos = () => useQuery({ queryKey: MY_PHOTOS_KEY, queryFn: getMyPhotos });

export const useMyStats = () => useQuery({ queryKey: MY_STATS_KEY, queryFn: getMyStats });

export function useCreateProfile() {
  const invalidate = useInvalidateProfile();
  return useMutation({ mutationFn: createProfile, onSuccess: invalidate });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateProfile();
  return useMutation({
    mutationFn: updateProfile,
    onSuccess: (view) => {
      queryClient.setQueryData(MY_PROFILE_KEY, view);
      return invalidate();
    },
  });
}

/** UC-16. Після успіху сторінка робить локальний вихід (useLocalLogout) — кеш чиститься там. */
export const useDeleteProfile = () => useMutation({ mutationFn: deleteProfile });

export function useUploadPhoto() {
  const invalidate = useInvalidateProfile();
  return useMutation({ mutationFn: uploadPhoto, onSuccess: invalidate });
}

export function useDeletePhoto() {
  const invalidate = useInvalidateProfile();
  return useMutation({ mutationFn: deletePhoto, onSuccess: invalidate });
}

export function useSetMainPhoto() {
  const invalidate = useInvalidateProfile();
  return useMutation({ mutationFn: setMainPhoto, onSuccess: invalidate });
}
