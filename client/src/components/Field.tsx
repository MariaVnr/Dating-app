import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { BanIcon, EyeIcon, EyeOffIcon } from './icons';

/**
 * Поле форми: підпис, іконка ліворуч, сам елемент вводу, під ним — помилка або підказка.
 * Клас has-error фарбує рамку поля в червоний.
 */
export function Field({
  label,
  error,
  hint,
  icon,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className={error ? 'field has-error' : 'field'}>
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        {icon && <span className="input-icon">{icon}</span>}
        {children}
      </span>
      {/* Помилка важливіша за підказку, тому показуємо щось одне */}
      {error ? (
        <span className="field-error">{error}</span>
      ) : (
        hint && <span className="field-hint">{hint}</span>
      )}
    </label>
  );
}

/**
 * Поле пароля з кнопкою-оком. Стан visible — суто візуальний: він лише перемикає
 * type між password і text, значення й onChange приходять від форми без змін.
 */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <input {...props} type={visible ? 'text' : 'password'} className="input has-action" />
      <button
        type="button" // не submit: клік не відправляє форму
        className="input-action"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Сховати пароль' : 'Показати пароль'}
        aria-pressed={visible}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </>
  );
}

/** Загальна помилка форми з іконкою «заборона». role="alert" — диктор озвучить її одразу. */
export function AlertError({ children }: { children: ReactNode }) {
  return (
    <p className="alert-error" role="alert">
      <BanIcon />
      <span>{children}</span>
    </p>
  );
}
