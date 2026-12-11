import { useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  COMPLAINT_REASON_LABELS,
  DATING_GOAL_LABELS,
  plural,
  type AdminUserDetails,
  type Gender,
} from '@dating/shared';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AlertError } from '../../components/Field';
import { BanIcon, CheckIcon } from '../../components/icons';
import { PhotoGallery } from '../../components/PhotoGallery';
import { useAdminUser, useUnblockUser } from '../../hooks/admin';
import { formatDate, formatDateTime } from '../../utils/date';
import { errorMessage } from '../../utils/form';
import { BlockDialog } from './BlockDialog';
import { AccountStatusBadge, ComplaintStatusBadge } from './ui';

const GENDER_LABELS: Record<Gender, string> = { FEMALE: 'Жінка', MALE: 'Чоловік' };

/** Список передає свій URL у state.back; без нього (пряме посилання, перехід зі скарги) — весь список. */
function backPathFrom(state: unknown): string {
  const back = (state as { back?: unknown } | null)?.back;
  return typeof back === 'string' && back.startsWith('/admin/users') ? back : '/admin/users';
}

/** UC-18: профіль користувача для адміністратора. */
export function UserPage() {
  const { userId = '' } = useParams();
  const location = useLocation();
  const user = useAdminUser(userId);

  return (
    <>
      <header className="admin-head">
        <Link to={backPathFrom(location.state)} className="user-back">
          {'<- До користувачів'}
        </Link>
      </header>
      <div className="admin-content">
        {user.isPending && <p className="muted">Завантаження…</p>}
        {user.isError && <AlertError>{errorMessage(user.error)}</AlertError>}
        {user.data && <UserDetails user={user.data} />}
      </div>
    </>
  );
}

function UserDetails({ user }: { user: AdminUserDetails }) {
  const unblock = useUnblockUser();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const unblockingRef = useRef(false);

  const handleUnblock = () => {
    if (unblockingRef.current) return;
    unblockingRef.current = true;
    unblock.mutate(user.id, {
      onSuccess: () => setConfirmOpen(false),
      onSettled: () => {
        unblockingRef.current = false;
      },
    });
  };

  const p = user.profile;

  return (
    <div className="admin-user">
      {p ? (
        <PhotoGallery photos={p.photos} name={user.name} />
      ) : (
        <div className="admin-no-profile">Анкету ще не створено</div>
      )}

      <div className="admin-user-info">
        <section className="admin-card admin-box">
          <div className="admin-user-head">
            <h1>
              {user.name}, {user.age}
            </h1>
            <AccountStatusBadge status={user.status} blockedUntil={user.blockedUntil} />
          </div>
          <dl className="admin-dl">
            <dt>E-mail</dt>
            <dd>{user.email}</dd>
            <dt>Стать</dt>
            <dd>{GENDER_LABELS[user.gender]}</dd>
            <dt>Дата народження</dt>
            <dd>{formatDate(user.birthDate)}</dd>
            <dt>Реєстрація</dt>
            <dd>{formatDate(user.createdAt)}</dd>
            {p && (
              <>
                <dt>Місто</dt>
                <dd>{p.city}</dd>
                <dt>Мета знайомства</dt>
                <dd>{DATING_GOAL_LABELS[p.goal]}</dd>
              </>
            )}
          </dl>
          {p?.bio && (
            <div className="cp-section">
              <h3>Про себе</h3>
              <p className="admin-bio">{p.bio}</p>
            </div>
          )}
          {p && p.interests.length > 0 && (
            <div className="cp-section">
              <h3>Інтереси</h3>
              <ul className="user-tags">
                {p.interests.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="admin-user-actions">
            {user.status === 'BLOCKED' && (
              <button type="button" className="btn primary" onClick={() => setConfirmOpen(true)}>
                <CheckIcon size={18} />
                Розблокувати
              </button>
            )}
            {user.status === 'ACTIVE' && (
              <button type="button" className="btn danger" onClick={() => setBlockOpen(true)}>
                <BanIcon size={18} />
                Заблокувати
              </button>
            )}
            {user.status === 'PENDING' && (
              <p className="cp-note">Email ще не підтверджено - блокування недоступне</p>
            )}
          </div>
        </section>

        {user.block && (
          <section className="admin-card admin-box admin-block">
            <h2>Блокування</h2>
            <dl className="admin-dl">
              <dt>Причина</dt>
              <dd>{user.block.reasonLabel}</dd>
              <dt>Строк</dt>
              <dd>{user.block.until ? `до ${formatDateTime(user.block.until)}` : 'Безстроково'}</dd>
              {user.block.comment && (
                <>
                  <dt>Коментар</dt>
                  <dd>{user.block.comment}</dd>
                </>
              )}
            </dl>
          </section>
        )}

        <section className="admin-card admin-box">
          <h2>
            Скарги
            <span className="admin-head-count">
              {user.complaints} {plural(user.complaints, 'скарга', 'скарги', 'скарг')}
            </span>
          </h2>
          {user.complaintsList.length === 0 ? (
            <p className="muted small">Скарг на цього користувача немає</p>
          ) : (
            <ul className="admin-complaints">
              {user.complaintsList.map((c) => (
                <li key={c.id}>
                  <div className="admin-complaint-head">
                    <strong>{COMPLAINT_REASON_LABELS[c.reason]}</strong>
                    <ComplaintStatusBadge status={c.status} />
                  </div>
                  <span className="muted small">
                    {formatDateTime(c.createdAt)} · від {c.reporter.name}
                  </span>
                  {c.comment && <p className="small">«{c.comment}»</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {confirmOpen && (
        <ConfirmDialog
          title="Розблокувати акаунт?"
          confirmText="Розблокувати"
          pendingText="Розблоковуємо…"
          pending={unblock.isPending}
          error={unblock.isError && <AlertError>{errorMessage(unblock.error)}</AlertError>}
          onConfirm={handleUnblock}
          onClose={() => {
            setConfirmOpen(false);
            unblock.reset(); // помилка попередньої спроби не має лишатись при наступному відкритті
          }}
        >
          {user.name} знову зможе входити, а анкета повернеться в рекомендації.
        </ConfirmDialog>
      )}
      {blockOpen && <BlockDialog user={user} onClose={() => setBlockOpen(false)} />}
    </div>
  );
}
