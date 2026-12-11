import type {
  CreateInteractionDto,
  InteractionResult,
  NextRecommendationResponse,
  ReceivedLikesResponse,
  RecommendationSettings,
} from '@dating/shared';
import { api, post } from './http';

/** UC-05: перша анкета черги */
export const getNextRecommendation = () => api<NextRecommendationResponse>('/recommendations/next');

/** UC-17: поточні критерії підбору. */
export const getRecommendationSettings = () =>
  api<RecommendationSettings>('/recommendations/settings');

/** UC-17: зберегти всі критерії; */
export const updateRecommendationSettings = (dto: RecommendationSettings) =>
  api<RecommendationSettings>('/recommendations/settings', {
    method: 'PUT',
    body: JSON.stringify(dto),
  });

/** UC-07: лайк або пропуск */
export const rateProfile = (dto: CreateInteractionDto) =>
  post<InteractionResult>('/interactions', dto);

/** UC-14: хто лайкнув мене, а я ще не оцінив(-ла). */
export const getReceivedLikes = () => api<ReceivedLikesResponse>('/interactions/received');
