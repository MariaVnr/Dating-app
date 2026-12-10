import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuthStore } from '../store/auth';

/** Спільна шапка й навігація для всіх сторінок. */
export function Layout() {
  const { token, role, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/'); // UC-13: після виходу — головна сторінка
  };

  return (
    <>
      <header className="header">
        <Link to="/" className="logo">
          Знайомства
        </Link>
        <nav>
          {token ? (
            <>
              <NavLink to="/feed">Рекомендації</NavLink>
              <NavLink to="/likes">Лайки</NavLink>
              <NavLink to="/chats">Чати</NavLink>
              <NavLink to="/profile">Профіль</NavLink>
              {role === 'ADMIN' && <NavLink to="/admin">Адміністрування</NavLink>}
              <button onClick={handleLogout}>Вийти</button>
            </>
          ) : (
            <>
              <NavLink to="/login">Увійти</NavLink>
              <NavLink to="/register">Реєстрація</NavLink>
            </>
          )}
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </>
  );
}
