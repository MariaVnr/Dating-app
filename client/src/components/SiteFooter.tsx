import { NavLink } from 'react-router';

/** Футер публічних сторінок; NavLink підсвічує посилання на сторінку, де ми зараз. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-container site-footer-inner">
        <p>© 2026 SparkMatch. Курсова робота, КПІ ім. Ігоря Сікорського</p>
        <nav className="site-footer-links" aria-label="Документи">
          <NavLink to="/privacy">Політика конфіденційності</NavLink>
          <NavLink to="/rules">Правила спільноти</NavLink>
        </nav>
      </div>
    </footer>
  );
}
