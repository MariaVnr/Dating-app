import type { ReactNode } from 'react';
import { HeartIcon } from './icons';
import { Logo } from './Logo';

/**
 * Каркас сторінок /register, /verify, /login: ліворуч градієнтна панель з ілюстрацією,
 * праворуч форма. Заголовок і текст панелі на кожній сторінці свої — приходять пропсами.
 */
export function AuthLayout({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <Logo variant="light" />

        {/* Ілюстрація лише з CSS: дві картки-профілі і плашка «Це взаємно!» */}
        <div className="match-art" aria-hidden="true">
          <div className="match-card match-card-1">
            <span className="silhouette-head" />
            <span className="silhouette-body" />
          </div>
          <div className="match-card match-card-2">
            <span className="silhouette-head" />
            <span className="silhouette-body" />
          </div>
          <div className="match-pill">
            <span className="match-pill-icon">
              <HeartIcon size={18} />
            </span>
            <span>
              <b>Це взаємно!</b>
              <small>92% збіг інтересів</small>
            </span>
          </div>
        </div>

        <div className="auth-aside-text">
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-content">
          {/* На вузькому екрані панель схована, тому логотип показуємо над формою */}
          <div className="auth-mobile-logo">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
