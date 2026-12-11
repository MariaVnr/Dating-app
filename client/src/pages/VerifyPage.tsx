import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { verifyOtpSchema } from '@dating/shared';
import { resendOtp, verifyOtp } from '../api/auth';
import { ApiError } from '../api/http';
import { AlertError } from '../components/Field';
import { ClockIcon } from '../components/icons';
import { Stepper } from '../components/Stepper';
import { useStartSession } from '../hooks/auth';
import { useFormValidation } from '../hooks/useFormValidation';
import { errorMessage } from '../utils/form';

/** Скільки секунд кнопка «Надіслати ще раз» неактивна (як OTP_RESEND_COOLDOWN_SECONDS на сервері). */
const RESEND_COOLDOWN = 60;

/** Кількість цифр у коді — стільки клітинок малюємо. */
const CODE_LENGTH = 6;

/** Секунди → «мм:сс», напр. 45 → «00:45». padStart доповнює нулем зліва до двох знаків. */
function formatTime(seconds: number): string {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** UC-01: введення OTP-коду з листа. Email приходить у query-параметрі: /verify?email=... */
export function VerifyPage() {
  const [params] = useSearchParams();
  const email = params.get('email');
  const location = useLocation();
  const navigate = useNavigate();
  const startSession = useStartSession();

  const [code, setCode] = useState('');
  // Хук — до раннього return нижче: React вимагає однаковий порядок хуків при кожному рендері
  const validation = useFormValidation(verifyOtpSchema, { email, code });
  // Якщо код щойно надіслано (після реєстрації чи входу), таймер стартує одразу
  const [secondsLeft, setSecondsLeft] = useState(location.state?.codeSent ? RESEND_COOLDOWN : 0);

  // Зворотний відлік: щосекунди зменшуємо на 1, поки не дійде до 0
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer); // прибираємо таймер, якщо сторінку закрили
  }, [secondsLeft]);

  const verify = useMutation({
    mutationFn: verifyOtp,
    onSuccess: ({ accessToken }) => {
      startSession(accessToken);
      navigate('/onboarding', { replace: true }); // новий акаунт — далі створення анкети (UC-15)
    },
  });

  const resend = useMutation({
    mutationFn: resendOtp,
    onSuccess: () => {
      setSecondsLeft(RESEND_COOLDOWN);
      verify.reset(); // старе «Невірний код…» уже неактуальне
    },
    // 429 — код надсилали нещодавно; теж запускаємо таймер, щоб не тиснули марно
    onError: (error) => {
      if (error instanceof ApiError && error.status === 429) setSecondsLeft(RESEND_COOLDOWN);
    },
  });

  // Без email підтверджувати нічого — повертаємо на реєстрацію
  if (!email) return <Navigate to="/register" replace />;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const { result } = validation;
    if (!result.success) {
      validation.touchAll(); // Enter у полі при неповному коді — показуємо помилку
      return;
    }
    verify.mutate(result.data);
  };

  // Email з адреси сторінки користувач не вводить, тому його помилку (якщо адресу зіпсовано)
  // показуємо одразу, без touched — інакше кнопка була б неактивною без пояснення
  const codeError = validation.errorFor('code') ?? validation.errors.email;

  return (
    <form className="form" onSubmit={handleSubmit} onBlur={validation.handleBlur} noValidate>
      <Stepper current={2} />
      <Link to="/register" className="back-link">
        {'<- Назад'}
      </Link>
      <div className="auth-head">
        <h1 className="auth-title">Підтвердіть e-mail</h1>
        <p className="auth-subtitle">
          Ми надіслали 6-значний код на <b>{email}</b>. Введіть його нижче, щоб активувати акаунт.
        </p>
      </div>

      <label className={codeError ? 'field has-error' : 'field'}>
        <span className="visually-hidden">Код з листа</span>
        <span className="otp">
          {/* Шість клітинок лише показують цифри; вводимо в один прозорий input над ними.
              Тому вставка, автозаповнення one-time-code і Backspace працюють як у звичайному полі */}
          {Array.from({ length: CODE_LENGTH }, (_, i) => (
            <span
              key={i}
              className={`otp-cell${code[i] ? ' filled' : ''}${i === code.length ? ' current' : ''}`}
              aria-hidden="true"
            >
              {code[i]}
            </span>
          ))}
          <input
            className="otp-input"
            name="code"
            inputMode="numeric" // на телефоні відкриється цифрова клавіатура
            autoComplete="one-time-code"
            value={code}
            // Спершу лишаємо тільки цифри, потім обрізаємо до 6. Не через maxLength: браузер
            // обрізав би вставлене «123 456» (7 символів) до «123 45» ще до фільтрації — і цифра 6 губилась
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </span>
        {codeError && <span className="field-error">{codeError}</span>}
      </label>

      {/* Повідомлення сервера показуємо як є: «Невірний код. Залишилось спроб: 3» тощо */}
      {verify.isError && <AlertError>{errorMessage(verify.error)}</AlertError>}
      <button
        type="submit"
        className="btn primary block"
        disabled={!validation.isValid || verify.isPending}
      >
        {verify.isPending ? 'Перевіряємо…' : 'Підтвердити'}
      </button>

      {resend.isError && <AlertError>{errorMessage(resend.error)}</AlertError>}
      <p className="resend">
        {secondsLeft > 0 ? (
          <>
            <ClockIcon size={16} />
            <span>
              Надіслати код повторно через <b>{formatTime(secondsLeft)}</b>
            </span>
          </>
        ) : (
          <button
            type="button" // не submit: ця кнопка не повинна відправляти форму з кодом
            className="link-btn"
            disabled={resend.isPending}
            onClick={() => resend.mutate({ email })}
          >
            Надіслати код повторно
          </button>
        )}
      </p>
      {resend.isSuccess && secondsLeft > 0 && <p className="resend-ok">Новий код надіслано.</p>}
    </form>
  );
}
