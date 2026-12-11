import { Navigate, Outlet, useLocation } from 'react-router';
import type { Role } from '@dating/shared';
import { useAuthStore } from '../store/auth';
import { useMe } from '../hooks/auth';
import { AlertError } from './Field';

/** Пускає на вкладені маршрути лише авторизованих (і, якщо задано, з потрібною роллю). */
export function RequireAuth({ role }: { role?: Role }) {
  const token = useAuthStore((s) => s.token);
  const blocked = useAuthStore((s) => s.blocked);
  const me = useMe();
  const location = useLocation();

  if (blocked) return <Navigate to="/blocked" replace />;
  if (!token) return <Navigate to="/login" replace state={{ from: location }} />;
  if (me.isPending) return <p className="muted">Завантаження…</p>;
  if (me.isError) return <AlertError>Не вдалося завантажити дані: {me.error.message}</AlertError>;
  if (role && me.data.role !== role) return <Navigate to="/" replace />;
  return <Outlet />;
}
