import { Navigate, Outlet, useLocation } from 'react-router';
import type { Role } from '@dating/shared';
import { useAuthStore } from '../store/auth';

/** Пускає на вкладені маршрути лише авторизованих (і, якщо задано, з потрібною роллю). */
export function RequireAuth({ role }: { role?: Role }) {
  const auth = useAuthStore();
  const location = useLocation();

  if (!auth.token) return <Navigate to="/login" replace state={{ from: location }} />;
  if (role && auth.role !== role) return <Navigate to="/" replace />;
  return <Outlet />;
}
