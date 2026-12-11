import type { ComponentType } from 'react';
import { Link, NavLink, Outlet, useMatch, useNavigate } from 'react-router';
import type { PhotoView } from '@dating/shared';
import { Logo } from './Logo';
import { ToastHost } from './Toast';
import { FlameIcon, HeartOutlineIcon, LogoutIcon, MessageIcon, UserIcon } from './icons';
import { useLogout, useMe } from '../hooks/auth';
import { useChats } from '../hooks/chats';
import { useMyPhotos, useMyStats } from '../hooks/profile';
import { useReceivedLikes } from '../hooks/recommendations';
import { useRealtime } from '../realtime/socket';

interface NavItem {
  to: string;
  label: string;
  short: string;
  icon: ComponentType<{ size?: number }>;
  badge?: Badge;
}

/** Лічильники біля пунктів меню */
type Badge = 'likes' | 'chats';
const BADGE_LABELS: Record<Badge, string> = {
  likes: ', без відповіді: ',
  chats: ', з непрочитаними: ',
};

const NAV_ITEMS: NavItem[] = [
  { to: '/feed', label: 'Рекомендації', short: 'Рекомендації', icon: FlameIcon },
  { to: '/likes', label: 'Лайки', short: 'Лайки', icon: HeartOutlineIcon, badge: 'likes' },
  { to: '/chats', label: 'Чати', short: 'Чати', icon: MessageIcon, badge: 'chats' },
  { to: '/profile', label: 'Мій профіль', short: 'Профіль', icon: UserIcon },
];

function NavBadge({ count, label }: { count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span className="nav-badge">
      <span className="visually-hidden">{label}</span>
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
  useRealtime(); // сокет: нові повідомлення, метчі, присутність
  const likes = useReceivedLikes().data?.total ?? 0;
  const chats = useChats().data?.unreadChats ?? 0;
  const counts: Record<Badge, number> = { likes, chats };
  // Відкритий чат на телефоні: нижню панель ховаємо, поле введення - внизу екрана
  const chatOpen = useMatch('/chats/:matchId') !== null;

  return (
    <div className={chatOpen ? 'app app-chat-open' : 'app'}>
      <aside className="app-side">
        <div className="app-logo">
          <Logo />
        </div>
        <nav className="app-nav" aria-label="Основна навігація">
          {NAV_ITEMS.map(({ to, label, icon: Icon, badge }) => (
            <NavLink key={to} to={to}>
              <Icon size={24} />
              {label}
              {badge && <NavBadge count={counts[badge]} label={BADGE_LABELS[badge]} />}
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
              {badge && <NavBadge count={counts[badge]} label={BADGE_LABELS[badge]} />}
            </span>
            {short}
          </NavLink>
        ))}
      </nav>

      <ToastHost />
    </div>
  );
}
