import type { Me } from '../api/auth';

/**
 * Стартова сторінка після входу — в одному місці, щоб правило не розходилось між сторінками:
 * адміністратор → /admin (анкети для знайомств у нього немає і не буде);
 * користувач з анкетою → /feed; без анкети → /onboarding (UC-15).
 */
export function homePathFor(me: Pick<Me, 'role' | 'hasProfile'>): string {
  if (me.role === 'ADMIN') return '/admin';
  return me.hasProfile ? '/feed' : '/onboarding';
}
