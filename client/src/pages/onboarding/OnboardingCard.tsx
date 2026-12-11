import type { FocusEvent, FormEvent, ReactNode } from 'react';

/**
 * Спільна картка обох частин анкети: надпис «Анкета · частина N з 2», заголовок,
 * вміст і нижній рядок «← Назад · Частина N з 2 · кнопка відправки».
 */
export function OnboardingCard({
  part,
  title,
  subtitle,
  onSubmit,
  onBlur,
  onBack,
  submitLabel,
  submitDisabled,
  error,
  children,
}: {
  part: 1 | 2;
  title: string;
  subtitle: string;
  onSubmit: () => void;
  onBlur?: (e: FocusEvent<HTMLFormElement>) => void;
  /** Немає — кнопка «Назад» неактивна (частина 1). */
  onBack?: () => void;
  submitLabel: ReactNode;
  submitDisabled: boolean;
  /** Помилка над кнопками (.alert-error). */
  error?: ReactNode;
  children: ReactNode;
}) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault(); // без перезавантаження сторінки
    onSubmit();
  };

  return (
    <form className="onb-card" onSubmit={handleSubmit} onBlur={onBlur} noValidate>
      <header className="onb-head">
        <p className="onb-eyebrow">Анкета · частина {part} з 2</p>
        <h1 className="onb-title">{title}</h1>
        <p className="auth-subtitle">{subtitle}</p>
      </header>

      {children}

      {error}
      <footer className="onb-footer">
        <button type="button" className="link-btn" onClick={onBack} disabled={!onBack}>
          {'<- Назад'}
        </button>
        <span className="onb-part">Частина {part} з 2</span>
        <button type="submit" className="btn primary onb-next" disabled={submitDisabled}>
          {submitLabel}
        </button>
      </footer>
    </form>
  );
}
