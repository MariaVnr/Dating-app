import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, type Location } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ERROR_CODES, loginSchema, type BlockInfo, type LoginDto } from '@dating/shared';
import { getMe, login, resendOtp } from '../api/auth';
import { ApiError } from '../api/http';
import { AlertError, Field, PasswordInput } from '../components/Field';
import { LockIcon, MailIcon } from '../components/icons';
import { ME_KEY, useStartSession } from '../hooks/auth';
import { useFormValidation } from '../hooks/useFormValidation';
import { useAuthStore } from '../store/auth';
import { apiFieldErrors, errorMessage } from '../utils/form';
import { homePathFor } from '../utils/home-path';

/** UC-02: вхід за email і паролем. */
export function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' });
  const validation = useFormValidation(loginSchema, form);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const startSession = useStartSession();

  // Захищена сторінка, з якої RequireAuth перекинув сюди (якщо така була)
  const from = (location.state as { from?: Location } | null)?.from;

  const mutation = useMutation({
    mutationFn: async (dto: LoginDto) => {
      const { accessToken } = await login(dto);
      startSession(accessToken);
      // Чекаємо /auth/me, щоб знати, куди вести: створювати анкету чи до рекомендацій
      return queryClient.fetchQuery({ queryKey: ME_KEY, queryFn: getMe });
    },
    onSuccess: (me) => {
      if (from) navigate(from.pathname + from.search, { replace: true });
      // Без збереженої сторінки — стартова за роллю й наявністю анкети
      else navigate(homePathFor(me), { replace: true });
    },
    onError: async (error, dto) => {
      validation.setServerErrors(apiFieldErrors(error));
      // Акаунт заблоковано адміністратором -> окремий екран з причиною і строком (макет 13c)
      if (error instanceof ApiError && error.code === ERROR_CODES.ACCOUNT_BLOCKED) {
        if (error.details) useAuthStore.getState().setBlocked(error.details as BlockInfo);
        navigate('/blocked');
        return;
      }
      // Пароль правильний, але email не підтверджено → одразу надсилаємо новий код і ведемо на /verify
      if (error instanceof ApiError && error.code === ERROR_CODES.EMAIL_NOT_VERIFIED) {
        let codeSent = false;
        try {
          await resendOtp({ email: dto.email });
          codeSent = true;
        } catch {
          // 429 — код надсилали менше хвилини тому, він ще в пошті; просто переходимо
        }
        navigate(`/verify?email=${encodeURIComponent(dto.email)}`, { state: { codeSent } });
      }
    },
  });

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    validation.clearServerError(e.target.name);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const { result } = validation;
    if (!result.success) {
      validation.touchAll(); // Enter у полі при неправильній формі — показуємо помилки
      return;
    }
    mutation.mutate(result.data); // email уже без пробілів і малими літерами
  };

  // INVALID_CREDENTIALS сервер повертає з готовим текстом — показуємо над кнопкою.
  // EMAIL_NOT_VERIFIED і ACCOUNT_BLOCKED ведуть на інші сторінки, тут їх не показуємо
  const formError =
    mutation.isError &&
    !(
      mutation.error instanceof ApiError &&
      (mutation.error.code === ERROR_CODES.EMAIL_NOT_VERIFIED ||
        mutation.error.code === ERROR_CODES.ACCOUNT_BLOCKED)
    ) &&
    Object.keys(apiFieldErrors(mutation.error)).length === 0
      ? errorMessage(mutation.error)
      : null;

  return (
    <form className="form" onSubmit={handleSubmit} onBlur={validation.handleBlur} noValidate>
      <div className="auth-head">
        <h1 className="auth-title">З поверненням!</h1>
        <p className="auth-subtitle">
          Увійдіть, щоб переглянути нові рекомендації та повідомлення.
        </p>
      </div>

      <Field label="Електронна пошта" error={validation.errorFor('email')} icon={<MailIcon />}>
        <input
          className="input"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
        />
      </Field>
      <Field label="Пароль" error={validation.errorFor('password')} icon={<LockIcon />}>
        <PasswordInput
          name="password"
          autoComplete="current-password"
          value={form.password}
          onChange={handleChange}
        />
      </Field>

      {formError && <AlertError>{formError}</AlertError>}
      <button
        type="submit"
        className="btn primary block"
        disabled={!validation.isValid || mutation.isPending}
      >
        {mutation.isPending ? 'Входимо…' : 'Увійти'}
      </button>

      <p className="form-footer">
        Ще немає акаунту? <Link to="/register">Зареєструватися</Link>
      </p>
    </form>
  );
}
