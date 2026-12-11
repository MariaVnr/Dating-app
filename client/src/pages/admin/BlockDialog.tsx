import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BLOCK_COMMENT_MAX,
  BLOCK_DAYS_MAX,
  BLOCK_DAYS_PRESETS,
  BLOCK_REASON_LABELS,
  blockUserSchema,
  COMPLAINT_REASONS,
  plural,
  type BlockType,
  type ComplaintReason,
} from '@dating/shared';
import { AlertError } from '../../components/Field';
import { BanIcon, XIcon } from '../../components/icons';
import { useBlockUser } from '../../hooks/admin';
import { errorMessage, zodFieldErrors } from '../../utils/form';
import { Avatar } from './ui';

interface Props {
  user: {
    id: string;
    name: string;
    age: number;
    email: string;
    complaints: number;
    photoUrl: string | null;
  };
  /** Причина зі скарги, з якої відкрили діалог (макет 12); з профілю — не задана. */
  initialReason?: ComplaintReason;
  /** Діалог закрито: скасовано або блокування виконано. */
  onClose: () => void;
}

/** Обраний строк: один із готових або «Інший» (своє число днів). */
type Preset = (typeof BLOCK_DAYS_PRESETS)[number] | 'custom';

const daysLabel = (n: number) => `${n} ${plural(n, 'день', 'дні', 'днів')}`;

/** UC-12: «Блокування акаунту» (макет 13b). */
export function BlockDialog({ user, initialReason, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<BlockType>('TEMPORARY');
  const [preset, setPreset] = useState<Preset>(7);
  const [customDays, setCustomDays] = useState('');
  const [reason, setReason] = useState<ComplaintReason | ''>(initialReason ?? '');
  const [comment, setComment] = useState('');
  const block = useBlockUser();
  const submittingRef = useRef(false); // запобіжник подвійного кліку, як у скарзі

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const close = () => ref.current?.close();

  // Для безстрокового блокування строк не передаємо зовсім — так вимагає та сама схема
  let days: number | undefined;
  if (type === 'TEMPORARY') {
    days = preset === 'custom' ? (customDays === '' ? undefined : Number(customDays)) : preset;
  }
  // Перевіряємо тією ж blockUserSchema, що й сервер
  const parsed = blockUserSchema.safeParse({
    type,
    days,
    reason: reason || undefined,
    comment: comment.trim() || undefined,
  });
  const errors = parsed.success ? {} : zodFieldErrors(parsed.error);
  // Помилку строку показуємо лише для власного числа, коли його вже почали вводити
  const daysError = preset === 'custom' && customDays !== '' ? errors.days : undefined;

  const submitText =
    type === 'PERMANENT'
      ? 'Заблокувати назавжди'
      : days !== undefined && !errors.days
        ? `Заблокувати на ${daysLabel(days)}`
        : 'Заблокувати';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || !parsed.success) return;
    submittingRef.current = true;
    block.mutate(
      { userId: user.id, dto: parsed.data },
      {
        onSuccess: close, // списки, скарги, бейдж і деталі оновлює сам хук (інвалідація ['admin'])
        onSettled: () => {
          submittingRef.current = false;
        },
      },
    );
  };

  return (
    <dialog
      ref={ref}
      className="dialog block-dialog"
      aria-labelledby="block-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <button type="button" className="dialog-close" aria-label="Закрити" onClick={close}>
        <XIcon size={18} />
      </button>

      <form className="dialog-body" onSubmit={handleSubmit} noValidate>
        <h2 id="block-title" className="dialog-title">
          Блокування акаунту
        </h2>

        <div className="block-user">
          <Avatar id={user.id} name={user.name} photoUrl={user.photoUrl} size={44} />
          <div>
            <strong>
              {user.name}, {user.age}
            </strong>
            <span className="muted small">
              {user.email} · {user.complaints}{' '}
              {plural(user.complaints, 'скарга', 'скарги', 'скарг')}
            </span>
          </div>
        </div>

        <fieldset className="block-field">
          <legend>Тип блокування</legend>
          <div className="block-types">
            <label className="block-type">
              <input
                type="radio"
                name="type"
                checked={type === 'TEMPORARY'}
                onChange={() => setType('TEMPORARY')}
              />
              <span>
                <strong>Тимчасове</strong>
                <span>Обмеження доступу на певний строк</span>
              </span>
            </label>
            <label className="block-type">
              <input
                type="radio"
                name="type"
                checked={type === 'PERMANENT'}
                onChange={() => setType('PERMANENT')}
              />
              <span>
                <strong>Повне</strong>
                <span>Акаунт блокується без строку</span>
              </span>
            </label>
          </div>
        </fieldset>

        {type === 'TEMPORARY' && (
          <fieldset className="block-field">
            <legend>Строк блокування</legend>
            <div className="block-chips">
              {BLOCK_DAYS_PRESETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={preset === d}
                  onClick={() => setPreset(d)}
                >
                  {daysLabel(d)}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={preset === 'custom'}
                onClick={() => setPreset('custom')}
              >
                Інший
              </button>
            </div>
            {preset === 'custom' && (
              <div className="block-custom">
                <label htmlFor="block-days">Кількість днів (1-{BLOCK_DAYS_MAX})</label>
                <input
                  id="block-days"
                  className="input"
                  type="number"
                  min={1}
                  max={BLOCK_DAYS_MAX}
                  step={1}
                  value={customDays}
                  aria-invalid={daysError ? true : undefined}
                  aria-describedby={daysError ? 'block-days-error' : undefined}
                  onChange={(e) => setCustomDays(e.target.value)}
                />
                {daysError && (
                  <span id="block-days-error" className="block-error">
                    {daysError}
                  </span>
                )}
              </div>
            )}
          </fieldset>
        )}

        <div className="block-field">
          <label htmlFor="block-reason" className="block-label">
            Причина
          </label>
          <select
            id="block-reason"
            className="admin-select block-select"
            value={reason}
            onChange={(e) => setReason(e.target.value as ComplaintReason)}
          >
            <option value="" disabled>
              Оберіть причину
            </option>
            {COMPLAINT_REASONS.map((r) => (
              <option key={r} value={r}>
                {BLOCK_REASON_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        <div className="block-field">
          <label htmlFor="block-comment" className="block-label">
            Коментар для користувача (необов&apos;язково)
          </label>
          <textarea
            id="block-comment"
            className="complaint-comment"
            rows={2}
            maxLength={BLOCK_COMMENT_MAX}
            value={comment}
            aria-describedby="block-counter"
            placeholder="Користувач побачить його в листі про блокування"
            onChange={(e) => setComment(e.target.value)}
          />
          <span id="block-counter" className="complaint-counter">
            {comment.length} / {BLOCK_COMMENT_MAX}
          </span>
        </div>

        {block.isError && <AlertError>{errorMessage(block.error)}</AlertError>}

        <div className="dialog-actions block-actions">
          <button type="button" className="btn" onClick={close}>
            Скасувати
          </button>
          <button
            type="submit"
            className="btn danger"
            disabled={!parsed.success || block.isPending}
          >
            <BanIcon size={18} />
            {block.isPending ? 'Блокуємо…' : submitText}
          </button>
        </div>
      </form>
    </dialog>
  );
}
