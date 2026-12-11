import { NavLink, Outlet, useNavigate } from 'react-router';
import { Logo } from './Logo';
import { FlagIcon, UsersIcon } from './icons';
import { useLogout, useMe } from '../hooks/auth';
import { usePendingCount } from '../hooks/admin';

/** Каркас адмінки */
export function AdminLayout() {
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  // Бейдж оновлюється разом з усім ['admin'] після «Відхилити» чи блокування
  const pending = usePendingCount().data?.pending ?? 0;

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="admin">
      <aside className="admin-side">
        <div className="admin-brand">
          <Logo variant="light" />
          <span className="admin-tag">Модерація</span>
        </div>

        <nav className="admin-nav" aria-label="Розділи адміністрування">
          <NavLink to="/admin/complaints">
            <FlagIcon />
            Скарги
            {pending > 0 && (
              <span className="nav-badge">
                <span className="visually-hidden">, нових: </span>
                {pending}
              </span>
            )}
          </NavLink>
          <NavLink to="/admin/users">
            <UsersIcon />
            Користувачі
          </NavLink>
        </nav>

        <div className="admin-me">
          <span className="admin-me-avatar" aria-hidden="true">
            АД
          </span>
          <div className="admin-me-text">
            <strong>Модератор</strong>
            <span>{me.data?.email}</span>
          </div>
          <button type="button" className="admin-logout" onClick={handleLogout}>
            Вийти
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}
