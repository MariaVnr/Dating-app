import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/http';

interface Health {
  status: string;
  database: string;
}

/** UC-03: головна сторінка для неавторизованого користувача. */
export function HomePage() {
  const health = useQuery({ queryKey: ['health'], queryFn: () => api<Health>('/health') });

  return (
    <section className="hero">
      <h1>Знайди свою людину</h1>
      <p>
        Рекомендації на основі ваших інтересів, мети знайомства та відстані. Взаємний лайк відкриває
        чат.
      </p>
      <div className="actions">
        <Link to="/register" className="btn primary">
          Зареєструватися
        </Link>
        <Link to="/login" className="btn">
          Увійти
        </Link>
      </div>
      <p className="status">
        Сервер:{' '}
        {health.isPending
          ? 'перевірка…'
          : health.isError
            ? 'недоступний'
            : `${health.data.status}, база даних ${health.data.database}`}
      </p>
    </section>
  );
}
