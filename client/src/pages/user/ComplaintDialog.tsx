import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  COMPLAINT_COMMENT_MAX,
  COMPLAINT_REASON_LABELS,
  COMPLAINT_REASONS,
  createComplaintSchema,
  type ComplaintReason,
} from '@dating/shared';
import { AlertError } from '../../components/Field';
import { CheckIcon, FlagIcon, XIcon } from '../../components/icons';
import { useCreateComplaint } from '../../hooks/recommendations';
import { errorMessage } from '../../utils/form';

interface Props {
  target: { userId: string; name: string; age: number };
  /** Діалог закрито без скарги (Скасувати, хрестик, Esc, клік по фону). */
  onCancel: () => void;
  /** Скаргу надіслано і користувач закрив повідомлення «Дякуємо». */
  onDone: () => void;
}

/**
 * «Скарга на профіль» (макет 07b). Сторінка показує компонент лише коли діалог відкрито,
 * тож при кожному відкритті стан форми починається з нуля.
 */
export function ComplaintDialog({ target, onCancel, onDone }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ComplaintReason | null>(null);
  const [comment, setComment] = useState('');
  const complaint = useCreateComplaint();
  const sent = complaint.isSuccess;
  const submittingRef = useRef(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const close = () => ref.current?.close();

  const commentRequired = reason === 'OTHER';
  const canSubmit =
    reason !== null && (!commentRequired || comment.trim() !== '') && !complaint.isPending;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    // Ті самі правила, що й на сервері; кнопка й так неактивна, поки форма неправильна
    const parsed = createComplaintSchema.safeParse({
      targetId: target.userId,
      reason,
      comment: comment.trim() || undefined,
    });
    if (!parsed.success) return;
    submittingRef.current = true;
    complaint.mutate(parsed.data, {
      onSettled: () => {
        submittingRef.current = false;
      },
    });
  };

  return (
    <dialog
      ref={ref}
      className="dialog complaint-dialog"
      aria-labelledby="complaint-title"
      onClose={sent ? onDone : onCancel}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <button type="button" className="dialog-close" aria-label="Закрити" onClick={close}>
        <XIcon size={18} />
      </button>

      {sent ? (
        <div className="dialog-body complaint-done" role="status">
          <span className="complaint-icon success">
            <CheckIcon size={24} />
          </span>
          <h2 id="complaint-title" className="dialog-title">
            Дякуємо, скаргу передано модератору
          </h2>
          <p className="muted">Профіль більше не з&apos;явиться у ваших рекомендаціях.</p>
          <button type="button" className="btn primary block" onClick={close}>
            Повернутися
          </button>
        </div>
      ) : (
        <form className="dialog-body" onSubmit={handleSubmit} noValidate>
          <span className="complaint-icon">
            <FlagIcon size={24} />
          </span>
          <div>
            <h2 id="complaint-title" className="dialog-title">
              Скарга на профіль
            </h2>
            <p className="muted small">
              {target.name}, {target.age} · скарга анонімна, модератор розгляне її протягом 24
              годин.
            </p>
          </div>

          <fieldset className="complaint-reasons">
            <legend>Причина скарги</legend>
            {COMPLAINT_REASONS.map((r) => (
              <label key={r} className="complaint-reason">
                <input
                  type="radio"
                  name="reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                />
                {COMPLAINT_REASON_LABELS[r]}
              </label>
            ))}
          </fieldset>

          <div className="field">
            <label htmlFor="complaint-comment" className="complaint-label">
              Коментар {commentRequired ? '(обов’язково для «Інше»)' : '(необов’язково)'}
            </label>
            <textarea
              id="complaint-comment"
              className="complaint-comment"
              rows={3}
              maxLength={COMPLAINT_COMMENT_MAX}
              value={comment}
              required={commentRequired}
              aria-describedby="complaint-counter"
              placeholder="Що саме не так з цим профілем?"
              onChange={(e) => setComment(e.target.value)}
            />
            <span id="complaint-counter" className="complaint-counter">
              {comment.length} / {COMPLAINT_COMMENT_MAX}
            </span>
          </div>

          {complaint.isError && <AlertError>{errorMessage(complaint.error)}</AlertError>}

          <div className="dialog-actions">
            <button type="button" className="btn" onClick={close}>
              Скасувати
            </button>
            <button type="submit" className="btn danger" disabled={!canSubmit}>
              {complaint.isPending ? 'Надсилаємо…' : 'Надіслати скаргу'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
