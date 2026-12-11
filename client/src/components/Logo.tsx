import { Link } from 'react-router';
import { HeartIcon } from './icons';

/**
 * Логотип SparkMatch: градієнтний квадрат із сердечком і назва. Веде на головну.
 * variant="light" — білий текст (на градієнтній панелі), "dark" — темний (у шапці).
 */
export function Logo({ variant = 'dark' }: { variant?: 'light' | 'dark' }) {
  return (
    <Link to="/" className={`logo logo-${variant}`}>
      <span className="logo-mark">
        <HeartIcon size={18} />
      </span>
      <span className="logo-text">
        Spark<span className="logo-match">Match</span>
      </span>
    </Link>
  );
}
