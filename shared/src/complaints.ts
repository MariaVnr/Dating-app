import { z } from 'zod';

/** Причини скарги (FR-17); значення збігаються з enum ComplaintReason у schema.prisma. */
export const COMPLAINT_REASONS = [
  'FAKE_PROFILE',
  'OFFENSIVE_MESSAGES',
  'INAPPROPRIATE_CONTENT',
  'SPAM',
  'OTHER',
] as const;
export type ComplaintReason = (typeof COMPLAINT_REASONS)[number];

/** Назви причин для інтерфейсу (макет 07b). */
export const COMPLAINT_REASON_LABELS: Record<ComplaintReason, string> = {
  FAKE_PROFILE: 'Фейковий профіль',
  OFFENSIVE_MESSAGES: 'Образливі повідомлення',
  INAPPROPRIATE_CONTENT: 'Неприйнятний контент',
  SPAM: 'Спам або реклама',
  OTHER: 'Інше',
};

export const COMPLAINT_COMMENT_MAX = 500;
export const COMPLAINT_COMMENT_REQUIRED = 'Опишіть причину скарги';

/** POST /api/complaints — скарга на профіль (UC-08). */
export const createComplaintSchema = z
  .object({
    targetId: z.uuid('Некоректний ідентифікатор анкети'),
    reason: z.enum(COMPLAINT_REASONS, 'Оберіть причину скарги'),
    comment: z
      .string('Коментар має бути текстом')
      .trim()
      .max(COMPLAINT_COMMENT_MAX, `Коментар - не довше ${COMPLAINT_COMMENT_MAX} символів`)
      .optional(),
  })
  // «Інше» без пояснення модератору нічого не скаже, тому тут коментар обов'язковий
  .refine((v) => v.reason !== 'OTHER' || (v.comment ?? '') !== '', {
    path: ['comment'],
    message: COMPLAINT_COMMENT_REQUIRED,
  });

export type CreateComplaintDto = z.infer<typeof createComplaintSchema>;

/** Відповідь POST /api/complaints. */
export interface ComplaintCreated {
  id: string;
}
