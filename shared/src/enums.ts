// Значення збігаються з enum у server/prisma/schema.prisma.

export const GENDERS = ['MALE', 'FEMALE'] as const;
export type Gender = (typeof GENDERS)[number];

/** Мета знайомства (ПЗ, табл. 3.1 — матриця сумісності цілей). */
export const DATING_GOALS = [
  'SERIOUS_RELATIONSHIP',
  'CASUAL_DATING',
  'FRIENDSHIP',
  'COMMUNICATION',
] as const;
export type DatingGoal = (typeof DATING_GOALS)[number];

export const DATING_GOAL_LABELS: Record<DatingGoal, string> = {
  SERIOUS_RELATIONSHIP: 'Серйозні стосунки',
  CASUAL_DATING: "Побачення без зобов'язань",
  FRIENDSHIP: 'Дружба',
  COMMUNICATION: 'Спілкування',
};

export const ROLES = ['USER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

/** Оцінка анкети (UC-07): лайк або пропуск. */
export const INTERACTION_TYPES = ['LIKE', 'SKIP'] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

/** Статус акаунта (enum AccountStatus у schema.prisma). */
export const ACCOUNT_STATUSES = ['PENDING', 'ACTIVE', 'BLOCKED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** Статус скарги (enum ComplaintStatus у schema.prisma). */
export const COMPLAINT_STATUSES = ['PENDING', 'RESOLVED', 'REJECTED'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];
