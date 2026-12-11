import { Link } from 'react-router';
import { useMe } from '../hooks/auth';
import { useAuthStore } from '../store/auth';
import { homePathFor } from '../utils/home-path';
import { Logo } from './Logo';

export function SiteHeader() {
  const token = useAuthStore((s) => s.token);
  const me = useMe();

  return (
    <header className="site-header">
      <div className="site-container site-header-inner">
        <Logo />
        <nav className="site-nav" aria-label="Розділи сайту">
          <Link to="/#how">Як це працює</Link>
          <Link to="/#features">Безпека</Link>
          <Link to="/privacy">Політика конфіденційності</Link>
        </nav>
        <div className="site-header-actions">
          {token ? (
            me.data && (
              <Link to={homePathFor(me.data)} className="btn primary site-btn">
                До застосунку
              </Link>
            )
          ) : (
            <>
              <Link to="/login" className="btn site-btn">
                Увійти
              </Link>
              <Link to="/register" className="btn primary site-btn">
                Зареєструватися
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
