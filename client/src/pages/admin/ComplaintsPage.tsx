import { useCallback, useEffect, useRef } from 'react';
import {
  adminComplaintsQuerySchema,
  COMPLAINT_REASON_LABELS,
  COMPLAINT_REASONS,
  type AdminComplaintRow,
} from '@dating/shared';
import { AlertError } from '../../components/Field';
import { SearchIcon } from '../../components/icons';
import { useAdminComplaints } from '../../hooks/admin';
import { formatDayMonthTime } from '../../utils/date';
import { errorMessage } from '../../utils/form';
import { ComplaintPanel } from './ComplaintPanel';
import { useDebouncedSearch, useListParams } from './list-params';
import { Avatar, ComplaintStatusBadge, Pagination } from './ui';

/** UC-11: скарги користувачів */
export function ComplaintsPage() {
  const { query, params, update } = useListParams(adminComplaintsQuerySchema);
  const list = useAdminComplaints(query);
  // Обрана скарга теж в URL: після перезавантаження панель деталей лишається відкритою
  const selectedId = params.get('complaint');
  const setSelectedId = (id: string) => update({ complaint: id }, { keepPage: true });
  const panelRef = useRef<HTMLElement>(null);

  const commitSearch = useCallback((q: string) => update({ q }), [update]);
  const [search, setSearch] = useDebouncedSearch(query.q ?? '', commitSearch);

  // На вузькому екрані панель деталей — під таблицею: прокручуємо до неї після вибору
  useEffect(() => {
    if (selectedId && window.matchMedia('(max-width: 1023px)').matches) {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [selectedId]);

  const stats = list.data?.stats;
  const tabs = [
    { status: 'ALL', label: stats ? `Усі · ${stats.all}` : 'Усі' },
    { status: 'PENDING', label: stats ? `Нові · ${stats.pending}` : 'Нові' },
    { status: 'CLOSED', label: 'Закриті' },
  ] as const;

  return (
    <>
      <header className="admin-head">
        <h1>Скарги користувачів</h1>
        <label className="admin-search">
          <SearchIcon size={18} />
          <span className="visually-hidden">Пошук скарг за ім&apos;ям або e-mail</span>
          <input
            type="search"
            placeholder="Пошук за ім'ям або e-mail"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </header>

      <div className="admin-content admin-split">
        <div className="admin-col">
          <div className="admin-stats">
            <div className="admin-stat">
              <span>Нові</span>
              <strong className="stat-new">{stats?.pending ?? '-'}</strong>
            </div>
            <div className="admin-stat">
              <span>Закриті за тиждень</span>
              <strong className="stat-ok">{stats?.closedThisWeek ?? '-'}</strong>
            </div>
            <div className="admin-stat">
              <span>Заблоковано акаунтів</span>
              <strong className="stat-blocked">{stats?.blockedAccounts ?? '-'}</strong>
            </div>
          </div>

          <div className="admin-filters">
            <div className="admin-tabs" role="group" aria-label="Статус скарги">
              {tabs.map((t) => (
                <button
                  key={t.status}
                  type="button"
                  aria-pressed={query.status === t.status}
                  // PENDING — типове значення, тож у URL його не пишемо
                  onClick={() => update({ status: t.status === 'PENDING' ? null : t.status })}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <select
              className="admin-select"
              aria-label="Причина скарги"
              value={query.reason ?? ''}
              onChange={(e) => update({ reason: e.target.value || null })}
            >
              <option value="">Причина: усі</option>
              {COMPLAINT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {COMPLAINT_REASON_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <section className="admin-card" aria-label="Список скарг">
            {list.isError && <AlertError>{errorMessage(list.error)}</AlertError>}
            {list.isPending && <p className="admin-empty">Завантаження…</p>}
            {list.data && list.data.items.length === 0 && (
              <p className="admin-empty">Скарг не знайдено</p>
            )}
            {list.data && list.data.items.length > 0 && (
              <>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Дата</th>
                        <th>На кого</th>
                        <th className="col-optional">Від кого</th>
                        <th className="col-optional">Причина</th>
                        <th className="col-optional">Скарг</th>
                        <th>Статус</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.data.items.map((c) => (
                        <ComplaintRow
                          key={c.id}
                          complaint={c}
                          selected={c.id === selectedId}
                          onSelect={() => setSelectedId(c.id)}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={list.data.page}
                  total={list.data.total}
                  onChange={(page) => update({ page })}
                />
              </>
            )}
          </section>
        </div>

        <aside ref={panelRef} className="admin-panel" aria-label="Деталі скарги">
          {selectedId ? (
            <ComplaintPanel key={selectedId} complaintId={selectedId} />
          ) : (
            <p className="admin-empty">Оберіть скаргу в таблиці, щоб переглянути деталі</p>
          )}
        </aside>
      </div>
    </>
  );
}

function ComplaintRow({
  complaint: c,
  selected,
  onSelect,
}: {
  complaint: AdminComplaintRow;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <tr
      className={selected ? 'selected' : undefined}
      tabIndex={0}
      aria-selected={selected}
      onClick={onSelect}
      onKeyDown={(e) => e.key === 'Enter' && onSelect()}
    >
      <td className="muted">{formatDayMonthTime(c.createdAt)}</td>
      <td>
        <span className="admin-person">
          <Avatar id={c.target.id} name={c.target.name} photoUrl={c.target.photoUrl} />
          <strong>{c.target.name}</strong>
        </span>
      </td>
      <td className="muted col-optional">{c.reporter.name}</td>
      <td className="col-optional">{COMPLAINT_REASON_LABELS[c.reason]}</td>
      <td className={`col-optional ${c.target.complaints >= 3 ? 'many' : ''}`}>
        {c.target.complaints}
      </td>
      <td>
        <ComplaintStatusBadge status={c.status} />
      </td>
    </tr>
  );
}
