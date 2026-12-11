import { useEffect, useRef, type ReactNode } from 'react';
import { XIcon } from './icons';

interface Props {
  title: string;
  children: ReactNode;
  confirmText: string;
  pendingText: string;
  pending: boolean;
  error?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  title,
  children,
  confirmText,
  pendingText,
  pending,
  error,
  onConfirm,
  onClose,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const close = () => ref.current?.close();

  return (
    <dialog
      ref={ref}
      className="dialog complaint-dialog"
      aria-labelledby="confirm-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <button type="button" className="dialog-close" aria-label="Закрити" onClick={close}>
        <XIcon size={18} />
      </button>
      <div className="dialog-body">
        <h2 id="confirm-title" className="dialog-title">
          {title}
        </h2>
        <div className="muted">{children}</div>
        {error}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={close}>
            Скасувати
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={onConfirm}>
            {pending ? pendingText : confirmText}
          </button>
        </div>
      </div>
    </dialog>
  );
}
