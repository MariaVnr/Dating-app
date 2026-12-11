import { useCallback } from 'react';
import { Link, useLocation } from 'react-router';
import { adminUsersQuerySchema, plural, type AdminUsersQuery } from '@dating/shared';
import { AlertError } from '../../components/Field';
import { SearchIcon } from '../../components/icons';
import { useAdminUsers } from '../../hooks/admin';
import { formatDate } from '../../utils/date';
import { errorMessage } from '../../utils/form';
import { useDebouncedSearch, useListParams } from './list-params';
import { AccountStatusBadge, Avatar, Pagination } from './ui';

const MANY_COMPLAINTS = 3;

/** Вкладка: які параметри URL вона ставить і коли вважається обраною. */
const TABS: {
  label: string;
  changes: { status: string | null; minComplaints: number | null };
  isActive: (q: AdminUsersQuery) => boolean;
}[] = [
  {
    label: 'Усі',
    changes: { status: null, minComplaints: null },
    isActive: (q) => q.status === 'ALL' && q.minComplaints === undefined,
  },
  {
    label: 'Активні',
    changes: { status: 'ACTIVE', minComplaints: null },
    isActive: (q) => q.status === 'ACTIVE' && q.minComplaints === undefined,
  },
  {
    label: 'Неактивні', // email ще не підтверджено (PENDING)
    changes: { status: 'PENDING', minComplaints: null },
    isActive: (q) => q.status === 'PENDING' && q.minComplaints === undefined,
  },
  {
    label: 'Заблоковані',
    changes: { status: 'BLOCKED', minComplaints: null },
    isActive: (q) => q.status === 'BLOCKED' && q.minComplaints === undefined,
  },
  {
    label: `Скарги ≥ ${MANY_COMPLAINTS}`,
    changes: { status: null, minComplaints: MANY_COMPLAINTS },
    isActive: (q) => q.status === 'ALL' && q.minComplaints === MANY_COMPLAINTS,
  },
];

/** UC-18: список користувачів */
export function UsersPage() {
  const { query, update } = useListParams(adminUsersQuerySchema);
  const list = useAdminUsers(query);
  const location = useLocation();

  const commitSearch = useCallback((q: string) => update({ q }), [update]);
  const [search, setSearch] = useDebouncedSearch(query.q ?? '', commitSearch);

  const total = list.data?.total;

  return (
    <>
      <header className="admin-head">
        <h1>
          Користувачі
          {total !== undefined && (
            <span className="admin-head-count">
              {total} {plural(total, 'акаунт', 'акаунти', 'акаунтів')}
            </span>
          )}
        </h1>
      </header>

      <div className="admin-content admin-col">
        <div className="admin-filters">
          <label className="admin-search">
            <SearchIcon size={18} />
            <span className="visually-hidden">Пошук користувачів</span>
            <input
              type="search"
              placeholder="Пошук за ім'ям або e-mail"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="admin-tabs" role="group" aria-label="Фільтр користувачів">
            {TABS.map((t) => (
              <button
                key={t.label}
                type="button"
                aria-pressed={t.isActive(query)}
                onClick={() => update(t.changes)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <section className="admin-card" aria-label="Список користувачів">
          {list.isError && <AlertError>{errorMessage(list.error)}</AlertError>}
          {list.isPending && <p className="admin-empty">Завантаження…</p>}
          {list.data && list.data.items.length === 0 && (
            <p className="admin-empty">Користувачів не знайдено</p>
          )}
          {list.data && list.data.items.length > 0 && (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Користувач</th>
                      <th className="col-optional">E-mail</th>
                      <th className="col-optional">Реєстрація</th>
                      <th>Статус</th>
                      <th className="col-optional">Скарги</th>
                      <th>Дії</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.items.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <span className="admin-person">
                            <Avatar id={u.id} name={u.name} photoUrl={u.photoUrl} />
                            <strong>
                              {u.name}, {u.age}
                            </strong>
                          </span>
                        </td>
                        <td className="muted col-optional">{u.email}</td>
                        <td className="muted col-optional">{formatDate(u.createdAt)}</td>
                        <td>
                          <AccountStatusBadge status={u.status} blockedUntil={u.blockedUntil} />
                        </td>
                        <td
                          className={`col-optional ${u.complaints >= MANY_COMPLAINTS ? 'many' : ''}`}
                        >
                          {u.complaints}
                        </td>
                        <td>
                          {/* back — щоб «<- До користувачів» повернув на той самий фільтр і сторінку */}
                          <Link
                            to={`/admin/users/${u.id}`}
                            state={{ back: location.pathname + location.search }}
                            className="btn admin-row-btn"
                          >
                            Профіль
                          </Link>
                        </td>
                      </tr>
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
    </>
  );
}
