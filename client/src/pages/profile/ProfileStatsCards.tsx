import type { ReactNode } from 'react';
import type { Trend } from '@dating/shared';
import { AlertError } from '../../components/Field';
import { ChartIcon, EyeIcon, HeartOutlineIcon, SparklesIcon } from '../../components/icons';
import { useMyStats } from '../../hooks/profile';
import { errorMessage } from '../../utils/form';

function percentChange({ current, previous }: Trend): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function countChange({ current, previous }: Trend): number | null {
  const diff = current - previous;
  return diff === 0 ? null : diff;
}

function ChangeBadge({ value, unit }: { value: number | null; unit: '%' | '' }) {
  if (value === null) return null;
  return (
    <span className={`stat-change ${value > 0 ? 'up' : 'down'}`}>
      <span className="visually-hidden">Порівняно з попереднім тижнем: </span>
      {value > 0 ? '+' : ''}
      {value}
      {unit}
    </span>
  );
}

function StatRow({
  icon,
  tone,
  label,
  value,
  change,
}: {
  icon: ReactNode;
  tone: 'pink' | 'violet';
  label: string;
  value: number | undefined;
  change: ReactNode;
}) {
  return (
    <li className="stat-row">
      <span className={`stat-icon ${tone}`}>{icon}</span>
      <span className="stat-text">
        <span className="stat-label">{label}</span>
        {}
        <strong className="stat-value">{value ?? '-'}</strong>
      </span>
      {change}
    </li>
  );
}

export function ProfileStatsCards() {
  const stats = useMyStats();
  const week = stats.data?.week;
  const completeness = stats.data?.completeness;

  return (
    <>
      <section className="profile-card stats-card" aria-labelledby="stats-title">
        <div>
          <h2 id="stats-title" className="stats-title">
            <ChartIcon size={20} />
            Статистика профілю
          </h2>
          <p className="stats-subtitle">за останні 7 днів</p>
        </div>

        {stats.isError ? (
          <AlertError>{errorMessage(stats.error)}</AlertError>
        ) : (
          <ul className="stat-list" aria-busy={stats.isPending}>
            <StatRow
              icon={<EyeIcon />}
              tone="pink"
              label="Перегляди"
              value={week?.views.current}
              change={week && <ChangeBadge value={percentChange(week.views)} unit="%" />}
            />
            <StatRow
              icon={<HeartOutlineIcon />}
              tone="pink"
              label="Отримані лайки"
              value={week?.likes.current}
              change={week && <ChangeBadge value={percentChange(week.likes)} unit="%" />}
            />
            <StatRow
              icon={<SparklesIcon />}
              tone="violet"
              label="Метчі"
              value={week?.matches.current}
              change={week && <ChangeBadge value={countChange(week.matches)} unit="" />}
            />
          </ul>
        )}
      </section>

      {}
      {!stats.isError && (
        <section className="profile-card completeness-card" aria-labelledby="completeness-title">
          <h2 id="completeness-title" className="completeness-title">
            {completeness
              ? `Анкета заповнена на ${completeness.percent}%`
              : 'Анкета заповнена на -'}
          </h2>
          <div
            className="completeness-bar"
            role="progressbar"
            aria-label="Заповненість анкети"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completeness?.percent ?? 0}
          >
            <span style={{ width: `${completeness?.percent ?? 0}%` }} />
          </div>
          {completeness && (
            <p className="completeness-hint">{completeness.hint ?? 'Анкету заповнено повністю'}</p>
          )}
        </section>
      )}
    </>
  );
}
