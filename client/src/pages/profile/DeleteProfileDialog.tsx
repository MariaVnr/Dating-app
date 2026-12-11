import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { AlertError } from '../../components/Field';
import { useLocalLogout } from '../../hooks/auth';
import { useDeleteProfile } from '../../hooks/profile';
import { errorMessage } from '../../utils/form';

const CONFIRM_WORD = 'ВИДАЛИТИ';

/**
 * UC-16: підтвердження видалення профілю (макет 09b).
 * Вбудований <dialog> з showModal(): браузер сам затемнює фон (::backdrop),
 * тримає фокус усередині діалогу і закриває його клавішею Esc.
 */
export function DeleteProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState('');
  const remove = useDeleteProfile();
  const localLogout = useLocalLogout();
  const navigate = useNavigate();

  // Стан open у React → методи showModal()/close() елемента <dialog>
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  const close = () => ref.current?.close(); // далі спрацює onClose нижче

  const handleDelete = () =>
    remove.mutate(undefined, {
      onSuccess: () => {
        // Акаунта вже немає: лише локальний вихід, без POST /auth/logout (дав би 401)
        navigate('/', { replace: true });
        localLogout();
      },
    });

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="delete-title"
      // Закрито будь-яким способом (Esc, клік по фону, «Скасувати») — скидаємо введене
      onClose={() => {
        setConfirm('');
        remove.reset();
        onClose();
      }}
      // Поки йде видалення, Esc не закриває діалог
      onCancel={(e) => remove.isPending && e.preventDefault()}
      // Клік по затемненому фону: подія приходить на сам <dialog>, бо вміст — у .dialog-body
      onClick={(e) => e.target === e.currentTarget && !remove.isPending && close()}
    >
      <div className="dialog-body">
        <h2 id="delete-title" className="dialog-title">
          Видалити профіль?
        </h2>
        <p className="muted">
          Анкета, фото, метчі та листування буде видалено без можливості відновлення.
        </p>

        <label className="field">
          <span className="field-label">Введіть «{CONFIRM_WORD}» для підтвердження</span>
          <input
            className="input"
            value={confirm}
            autoComplete="off"
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>

        {remove.isError && <AlertError>{errorMessage(remove.error)}</AlertError>}

        <div className="dialog-actions">
          <button type="button" className="btn" onClick={close} disabled={remove.isPending}>
            Скасувати
          </button>
          <button
            type="button"
            className="btn danger"
            disabled={confirm.trim() !== CONFIRM_WORD || remove.isPending}
            onClick={handleDelete}
          >
            {remove.isPending ? 'Видаляємо…' : 'Видалити'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
