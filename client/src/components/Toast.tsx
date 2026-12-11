import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useToastStore } from '../store/toast';
import { XIcon } from './icons';

/** Скільки показується сповіщення. */
const TOAST_MS = 5000;

/**
 * Сповіщення в правому верхньому куті. role="status" — диктор прочитає його,
 * не перериваючи користувача. Зникає саме через 5 с.
 */
export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  const hide = useToastStore((s) => s.hide);
  const navigate = useNavigate();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hide, TOAST_MS);
    return () => clearTimeout(timer); // нове сповіщення — таймер з початку
  }, [toast, hide]);

  return (
    <div className="toast-host" role="status">
      {toast && (
        <div className="toast" key={toast.id}>
          <span className="toast-text">{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                hide();
                navigate(toast.action!.to);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button type="button" className="toast-close" aria-label="Закрити" onClick={hide}>
            <XIcon size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
