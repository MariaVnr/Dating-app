import { z } from 'zod';
import { COMPLAINT_REASONS, type ComplaintReason } from './complaints.js';
import type { AccountStatus, ComplaintStatus, DatingGoal, Gender } from './enums.js';

// ---------- Блокування (UC-12) ----------

/** Причини блокування — ті самі значення, що й у скарг, але назви з боку модератора (макет 13b). */
export const BLOCK_REASON_LABELS: Record<ComplaintReason, string> = {
  FAKE_PROFILE: 'Фейковий профіль / шахрайство',
  OFFENSIVE_MESSAGES: 'Образлива поведінка',
  INAPPROPRIATE_CONTENT: 'Неприйнятний контент',
  SPAM: 'Спам або реклама',
  OTHER: 'Інше порушення правил',
};

/** Готові строки тимчасового блокування в днях і найбільший можливий строк. */
export const BLOCK_DAYS_PRESETS = [1, 7, 30] as const;
export const BLOCK_DAYS_MAX = 365;
export const BLOCK_COMMENT_MAX = 500;

export const BLOCK_TYPES = ['TEMPORARY', 'PERMANENT'] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

/** POST /api/admin/users/:id/block. */
export const blockUserSchema = z
  .object({
    type: z.enum(BLOCK_TYPES, 'Оберіть тип блокування'),
    days: z
      .number('Вкажіть строк числом')
      .int('Строк має бути цілим числом днів')
      .min(1, `Строк - від 1 до ${BLOCK_DAYS_MAX} днів`)
      .max(BLOCK_DAYS_MAX, `Строк - від 1 до ${BLOCK_DAYS_MAX} днів`)
      .optional(),
    reason: z.enum(COMPLAINT_REASONS, 'Оберіть причину блокування'),
    comment: z
      .string('Коментар має бути текстом')
      .trim()
      .max(BLOCK_COMMENT_MAX, `Коментар - не довше ${BLOCK_COMMENT_MAX} символів`)
      .optional(),
  })
  .refine((v) => v.type !== 'TEMPORARY' || v.days !== undefined, {
    path: ['days'],
    message: 'Вкажіть строк блокування',
  })
  .refine((v) => v.type !== 'PERMANENT' || v.days === undefined, {
    path: ['days'],
    message: 'Для безстрокового блокування строк не вказується',
  });

export type BlockUserDto = z.infer<typeof blockUserSchema>;

/** Відомості про блокування для адміністратора і для екрана заблокованого (макет 13c). */
export interface BlockInfo {
  reason: ComplaintReason;
  reasonLabel: string;
  comment: string | null;
  until: string | null;
  complaints: number;
}

// ---------- Списки з фільтрами ----------

export const PAGE_SIZE = 20;

const pageField = z.coerce
  .number('Номер сторінки має бути числом')
  .int('Номер сторінки має бути цілим')
  .min(1, 'Номер сторінки - від 1')
  .default(1);
const searchField = z.string().trim().max(100, 'Пошуковий запит - до 100 символів').optional();

export const ADMIN_USER_FILTERS = ['ALL', 'ACTIVE', 'PENDING', 'BLOCKED'] as const;

/** GET /api/admin/users?q=&status=&minComplaints=&page= */
export const adminUsersQuerySchema = z.object({
  q: searchField,
  status: z.enum(ADMIN_USER_FILTERS, 'Невідомий статус').default('ALL'),
  minComplaints: z.coerce
    .number('Кількість скарг має бути числом')
    .int('Кількість скарг має бути цілою')
    .min(0, 'Кількість скарг - від 0 до 1000')
    .max(1000, 'Кількість скарг - від 0 до 1000')
    .optional(),
  page: pageField,
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

/** CLOSED — розглянуті скарги (RESOLVED або REJECTED). */
export const ADMIN_COMPLAINT_FILTERS = ['ALL', 'PENDING', 'CLOSED'] as const;

/** GET /api/admin/complaints?status=&reason=&q=&page= ; q — ім'я або email того, на кого скарга. */
export const adminComplaintsQuerySchema = z.object({
  status: z.enum(ADMIN_COMPLAINT_FILTERS, 'Невідомий статус').default('PENDING'),
  reason: z.enum(COMPLAINT_REASONS, 'Невідома причина').optional(),
  q: searchField,
  page: pageField,
});
export type AdminComplaintsQuery = z.infer<typeof adminComplaintsQuerySchema>;

/** Сторінка списку. */
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ---------- Користувачі (UC-18) ----------

export interface AdminUserRow {
  id: string;
  name: string;
  age: number;
  email: string;
  createdAt: string;
  status: AccountStatus;
  blockedUntil: string | null;
  /** Усі скарги на цього користувача. */
  complaints: number;
  /** Головне фото або null. */
  photoUrl: string | null;
}

/** Скарга на користувача — у його картці (новіші вище). */
export interface AdminUserComplaint {
  id: string;
  createdAt: string;
  reason: ComplaintReason;
  status: ComplaintStatus;
  comment: string | null;
  reporter: { id: string; name: string };
}

export interface AdminUserDetails extends AdminUserRow {
  birthDate: string;
  gender: Gender;
  /** Анкета; null — ще не створена. */
  profile: {
    city: string;
    goal: DatingGoal;
    bio: string;
    interests: string[];
    photos: { id: string; url: string }[];
  } | null;
  /** null — не заблоковано. */
  block: BlockInfo | null;
  complaintsList: AdminUserComplaint[];
}

// ---------- Скарги (UC-11) ----------

export interface AdminComplaintRow {
  id: string;
  createdAt: string;
  reason: ComplaintReason;
  status: ComplaintStatus;
  target: {
    id: string;
    name: string;
    age: number;
    photoUrl: string | null;
    status: AccountStatus;
    /** Усі скарги на цього користувача. */
    complaints: number;
  };
  reporter: { id: string; name: string };
}

export interface AdminComplaintsStats {
  /** Усі скарги будь-якого статусу. */
  all: number;
  pending: number;
  /** Розглянуто за останні 7 діб. */
  closedThisWeek: number;
  /** Заблоковані користувачі (USER зі статусом BLOCKED). */
  blockedAccounts: number;
}

/** Відповідь GET /api/admin/complaints. */
export type AdminComplaintsPage = Paged<AdminComplaintRow> & { stats: AdminComplaintsStats };

export interface AdminComplaintDetails extends AdminComplaintRow {
  comment: string | null;
  resolvedAt: string | null;
  target: AdminComplaintRow['target'] & { email: string; createdAt: string };
  /** Інші скарги на цього ж користувача (новіші вище). */
  otherComplaints: {
    id: string;
    createdAt: string;
    reason: ComplaintReason;
    status: ComplaintStatus;
  }[];
}
