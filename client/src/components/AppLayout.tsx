import type { ComponentType } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import type { PhotoView } from '@dating/shared';
import { Logo } from './Logo';
import { FlameIcon, HeartOutlineIcon, LogoutIcon, MessageIcon, UserIcon } from './icons';
import { useLogout, useMe } from '../hooks/auth';
import { useMyPhotos, useMyStats } from '../hooks/profile';
import { useReceivedLikes } from '../hooks/recommendations';

interface NavItem {
  to: string;
  label: string;
  short: string;
  icon: ComponentType<{ size?: number }>;
  badge?: 'likes';
}

const NAV_ITEMS: NavItem[] = [
  { to: '/feed', label: 'Рекомендації', short: 'Рекомендації', icon: FlameIcon },
  { to: '/likes', label: 'Лайки', short: 'Лайки', icon: HeartOutlineIcon, badge: 'likes' },
  { to: '/chats', label: 'Чати', short: 'Чати', icon: MessageIcon },
  { to: '/profile', label: 'Мій профіль', short: 'Профіль', icon: UserIcon },
];

function NavBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="nav-badge">
      <span className="visually-hidden">, без відповіді: </span>
      {count}
    </span>
  );
}

function UserCard() {
  const me = useMe().data;
  const photos = useMyPhotos().data ?? [];
  const percent = useMyStats().data?.completeness.percent;
  const logout = useLogout();
  const navigate = useNavigate();

  const main = photos.reduce<PhotoView | null>(
    (best, p) => (best === null || p.position < best.position ? p : best),
    null,
  );
  const name = me?.name ?? '';

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="app-user">
      <Link to="/profile" className="app-user-link" aria-label="Мій профіль">
        {main ? (
          <img className="app-user-avatar" src={main.url} alt="" />
        ) : (
          <span className="app-user-avatar initials" aria-hidden="true">
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="app-user-text">
          <span className="app-user-name">{name}</span>
          <span className="app-user-fill">
            Анкета: {percent === undefined ? '-' : `${percent}%`}
          </span>
        </span>
      </Link>
      <button type="button" className="app-user-logout" aria-label="Вийти" onClick={handleLogout}>
        <LogoutIcon size={20} />
      </button>
    </div>
  );
}

export function AppLayout() {
  const likes = useReceivedLikes().data?.total ?? 0;
  const counts = { likes };

  return (
    <div className="app">
      <aside className="app-side">
        <div className="app-logo">
          <Logo />
        </div>
        <nav className="app-nav" aria-label="Основна навігація">
          {NAV_ITEMS.map(({ to, label, icon: Icon, badge }) => (
            <NavLink key={to} to={to}>
              <Icon size={24} />
              {label}
              {badge && <NavBadge count={counts[badge]} />}
            </NavLink>
          ))}
        </nav>
        <UserCard />
      </aside>

      {}
      <header className="app-top">
        <Logo />
      </header>

      <main className="app-main">
        <div className="app-content">
          <Outlet />
        </div>
      </main>

      <nav className="app-tabs" aria-label="Основна навігація">
        {NAV_ITEMS.map(({ to, short, icon: Icon, badge }) => (
          <NavLink key={to} to={to}>
            <span className="app-tab-icon">
              <Icon size={24} />
              {badge && <NavBadge count={counts[badge]} />}
            </span>
            {short}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
