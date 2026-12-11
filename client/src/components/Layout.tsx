import { NavLink, Outlet, useNavigate } from 'react-router';
import { Logo } from './Logo';
import { useAuthStore } from '../store/auth';
import { useLogout, useMe } from '../hooks/auth';
import { useReceivedLikes } from '../hooks/recommendations';

/** Спільна шапка й навігація для всіх сторінок. */
export function Layout() {
  const token = useAuthStore((s) => s.token);
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  // Лічильник лайків — лише користувачу з анкетою (іншим сервер відповість 403)
  const likes = useReceivedLikes(me.data?.role === 'USER' && me.data.hasProfile);
  const likesCount = likes.data?.total ?? 0;

  const handleLogout = async () => {
    await logout();
    navigate('/'); // UC-13: після виходу — головна сторінка
  };

  return (
    <>
      <header className="header">
        <Logo />
        <nav>
          {token ? (
            <>
              {/* Адміністратор не знайомиться: лише його розділ; решта — навігація користувача */}
              {me.data?.role === 'ADMIN' ? (
                <NavLink to="/admin">Адміністрування</NavLink>
              ) : (
                <>
                  <NavLink to="/feed">Рекомендації</NavLink>
                  <NavLink to="/likes" className="nav-likes">
                    Лайки
                    {likesCount > 0 && (
                      <span className="nav-badge">
                        {}
                        <span className="visually-hidden">, без відповіді: </span>
                        {likesCount}
                      </span>
                    )}
                  </NavLink>
                  <NavLink to="/chats">Чати</NavLink>
                  <NavLink to="/profile">Профіль</NavLink>
                </>
              )}
              <button className="btn-outline" onClick={handleLogout}>
                Вийти
              </button>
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
