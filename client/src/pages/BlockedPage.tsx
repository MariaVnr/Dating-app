import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { plural } from '@dating/shared';
import { LockIcon } from '../components/icons';
import { useAuthStore } from '../store/auth';
import { formatDateTime } from '../utils/date';

const DAY_MS = 24 * 60 * 60 * 1000;

function untilText(until: string): string {
  const days = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / DAY_MS));
  return `до ${formatDateTime(until)} (ще ${days} ${plural(days, 'день', 'дні', 'днів')})`;
}

/** Екран заблокованого акаунта. Дані приходять з 403 ACCOUNT_BLOCKED. */
export function BlockedPage() {
  const [info] = useState(() => useAuthStore.getState().blocked);
  const clearBlocked = useAuthStore((s) => s.clearBlocked);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Кеш TanStack Query містить дані заблокованого користувача — вони більше не потрібні
  useEffect(() => {
    queryClient.clear();
  }, [queryClient]);

  // Пряме відкриття /blocked (або після перезавантаження) — даних немає
  if (!info) return <Navigate to="/login" replace />;

  const goHome = () => {
    clearBlocked();
    navigate('/');
  };

  return (
    <div className="blocked-page">
      <section className="blocked-card" aria-labelledby="blocked-title">
        <span className="blocked-icon">
          <LockIcon size={40} />
        </span>
        <h1 id="blocked-title">
          {info.until ? 'Ваш акаунт тимчасово заблоковано' : 'Ваш акаунт заблоковано'}
        </h1>
        <p className="muted">
          Модератор обмежив доступ до вашого профілю через порушення{' '}
          <Link to="/rules">Правил спільноти</Link>.
        </p>

        <dl className="blocked-info">
          <dt>Причина</dt>
          <dd>{info.reasonLabel}</dd>
          <dt>Строк</dt>
          <dd>{info.until ? untilText(info.until) : 'Безстроково'}</dd>
          <dt>Скарг</dt>
          <dd>{info.complaints}</dd>
        </dl>

        <button type="button" className="btn blocked-home" onClick={goHome}>
          На головну
        </button>
      </section>
    </div>
  );
}
