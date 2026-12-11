import { Navigate, Outlet } from 'react-router';
import { useMe } from '../hooks/auth';
import { homePathFor } from '../utils/home-path';

/**
 * Рекомендації, лайки, чати й профіль — лише для користувача з анкетою (UC-15).
 * Без анкети — на /onboarding; адміністратора (анкети в нього немає) — на /admin.
 * Стоїть усередині RequireAuth, тому дані /auth/me тут уже завантажені.
 */
export function RequireProfile() {
  const me = useMe();
  if (!me.data) return null; // RequireAuth сюди без даних не пустить
  if (me.data.role === 'ADMIN' || !me.data.hasProfile) {
    return <Navigate to={homePathFor(me.data)} replace />;
  }
  return <Outlet />;
}
