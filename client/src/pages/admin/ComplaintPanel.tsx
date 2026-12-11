import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { COMPLAINT_REASON_LABELS, plural } from '@dating/shared';
import { AlertError } from '../../components/Field';
import { BanIcon, EyeIcon, FlagIcon } from '../../components/icons';
import { useAdminComplaint, useRejectComplaint } from '../../hooks/admin';
import { formatDate, formatDateTime, formatDayMonth } from '../../utils/date';
import { errorMessage } from '../../utils/form';
import { BlockDialog } from './BlockDialog';
import { Avatar, ComplaintStatusBadge } from './ui';

/** Права панель макета 12: деталі обраної скарги і рішення модератора. */
export function ComplaintPanel({ complaintId }: { complaintId: string }) {
  const details = useAdminComplaint(complaintId);
  const reject = useRejectComplaint();
  const [blockOpen, setBlockOpen] = useState(false);
  const rejectingRef = useRef(false); // запобіжник подвійного кліку, як у скарзі

  if (details.isPending) return <p className="admin-empty">Завантаження…</p>;
  if (details.isError) return <AlertError>{errorMessage(details.error)}</AlertError>;

  const c = details.data;
  const t = c.target;

  const handleReject = () => {
    if (rejectingRef.current) return;
    rejectingRef.current = true;
    reject.mutate(c.id, {
      onSettled: () => {
        rejectingRef.current = false;
      },
    });
  };

  return (
    <div className="complaint-panel">
      <div className="cp-head">
        <div>
          <h2>Скарга #{c.id.slice(0, 4)}</h2>
          <p className="muted small">
            {formatDateTime(c.createdAt)} · від {c.reporter.name}
          </p>
        </div>
        <ComplaintStatusBadge status={c.status} />
      </div>

      <div className="cp-target">
        <Avatar id={t.id} name={t.name} photoUrl={t.photoUrl} size={72} />
        <div>
          <strong>
            {t.name}, {t.age}
          </strong>
          <span className="muted small">{t.email}</span>
          <span className="muted small">Зареєстрований {formatDate(t.createdAt)}</span>
          <span className="cp-count">
            <FlagIcon size={14} />
            {t.complaints} {plural(t.complaints, 'скарга', 'скарги', 'скарг')} на акаунт
          </span>
        </div>
      </div>

      <div className="cp-section">
        <h3>Причина</h3>
        <p className="cp-reason">{COMPLAINT_REASON_LABELS[c.reason]}</p>
      </div>

      {c.comment && (
        <div className="cp-section">
          <h3>Коментар скаржника</h3>
          <blockquote className="cp-comment">«{c.comment}»</blockquote>
        </div>
      )}

      <div className="cp-section">
        <h3>Інші скарги на цей акаунт</h3>
        {c.otherComplaints.length === 0 ? (
          <p className="muted small">Інших скарг немає</p>
        ) : (
          <ul className="cp-others">
            {c.otherComplaints.map((o) => (
              <li key={o.id}>
                <span className="muted">{formatDayMonth(o.createdAt)}</span>
                {COMPLAINT_REASON_LABELS[o.reason]}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="cp-actions">
        <Link to={`/admin/users/${t.id}`} className="btn">
          <EyeIcon size={18} />
          Переглянути профіль
        </Link>

        {c.status === 'PENDING' ? (
          <>
            <button
              type="button"
              className="btn"
              disabled={reject.isPending}
              onClick={handleReject}
            >
              {reject.isPending ? 'Відхиляємо…' : 'Відхилити'}
            </button>
            {t.status === 'BLOCKED' ? (
              <p className="cp-note">Акаунт уже заблоковано</p>
            ) : (
              <button type="button" className="btn danger" onClick={() => setBlockOpen(true)}>
                <BanIcon size={18} />
                Заблокувати акаунт
              </button>
            )}
          </>
        ) : (
          c.resolvedAt && <p className="cp-note">Скаргу закрито {formatDateTime(c.resolvedAt)}</p>
        )}
        {reject.isError && <AlertError>{errorMessage(reject.error)}</AlertError>}
      </div>

      {blockOpen && (
        <BlockDialog user={t} initialReason={c.reason} onClose={() => setBlockOpen(false)} />
      )}
    </div>
  );
}
