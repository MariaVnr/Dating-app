import type {
  CreateProfileDto,
  InterestView,
  PhotoView,
  ProfileStats,
  ProfileView,
  UpdateProfileDto,
} from '@dating/shared';
import { api, post } from './http';

/** Словник інтересів для вибору в анкеті (FR-24). */
export const getInterests = () => api<InterestView[]>('/interests');

/** Своя анкета; 404, якщо її ще не створено. */
export const getMyProfile = () => api<ProfileView>('/profiles/me');

/** Статистика профілю за тиждень і заповненість анкети (макет 09); 404 — анкети немає. */
export const getMyStats = () => api<ProfileStats>('/profiles/me/stats');

/** UC-15: створення анкети -> 201 ProfileView. */
export const createProfile = (dto: CreateProfileDto) => post<ProfileView>('/profiles/me', dto);

/** UC-04: редагування — лише змінені поля. */
export const updateProfile = (dto: UpdateProfileDto) =>
  api<ProfileView>('/profiles/me', { method: 'PATCH', body: JSON.stringify(dto) });

/** UC-16: видалення профілю назавжди -> 204. */
export const deleteProfile = () => api<null>('/profiles/me', { method: 'DELETE' });

/** Свої фото за position (працює й до створення анкети). */
export const getMyPhotos = () => api<PhotoView[]>('/profiles/me/photos');

/**
 * Завантаження одного фото. FormData — формат multipart/form-data;
 * Content-Type з межею (boundary) браузер поставить сам, тому http.ts його не задає.
 */
export const uploadPhoto = (file: File) => {
  const body = new FormData();
  body.append('photo', file); // назва поля — як у FileInterceptor('photo') на сервері
  return api<PhotoView>('/profiles/me/photos', { method: 'POST', body });
};

export const deletePhoto = (id: string) =>
  api<null>(`/profiles/me/photos/${id}`, { method: 'DELETE' });

/** Зробити фото головним -> новий список фото за position. */
export const setMainPhoto = (id: string) =>
  api<PhotoView[]>(`/profiles/me/photos/${id}/main`, { method: 'PATCH' });
