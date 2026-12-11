import type { ComplaintCreated, CreateComplaintDto, ProfileDetails } from '@dating/shared';
import { api, post } from './http';

/** UC-06: картка профілю іншого користувача. */
export const getProfileDetails = (userId: string) =>
  api<ProfileDetails>(`/profiles/${encodeURIComponent(userId)}`);

/** FR-17: скарга на профіль. */
export const createComplaint = (dto: CreateComplaintDto) =>
  post<ComplaintCreated>('/complaints', dto);
