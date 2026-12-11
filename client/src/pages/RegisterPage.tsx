import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { registerSchema, type RegisterInput } from '@dating/shared';
import { register } from '../api/auth';
import { AlertError, Field, PasswordInput } from '../components/Field';
import { CalendarIcon, LockIcon, MailIcon, UserIcon } from '../components/icons';
import { Stepper } from '../components/Stepper';
import { useFormValidation } from '../hooks/useFormValidation';
import { apiFieldErrors, errorMessage } from '../utils/form';

const EMPTY_FORM = {
  email: '',
  password: '',
  confirmPassword: '',
  name: '',
  birthDate: '', // input type=date дає рядок «РРРР-ММ-ДД»
  gender: '',
};

/** UC-01: реєстрація. Після успіху — введення OTP-коду з листа. */
export function RegisterPage() {
  const [form, setForm] = useState(EMPTY_FORM);
  // Та сама схема, що й на сервері, — перевіряється при кожній зміні форми
  const validation = useFormValidation(registerSchema, form);
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: register,
    // email у відповіді вже нормалізований сервером (без пробілів, малими літерами)
    onSuccess: ({ email }) =>
      navigate(`/verify?email=${encodeURIComponent(email)}`, { state: { codeSent: true } }),
    onError: (error) => validation.setServerErrors(apiFieldErrors(error)),
  });

  // Одна функція на всі поля: name елемента збігається з ключем у form
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    validation.clearServerError(e.target.name);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault(); // без цього браузер перезавантажив би сторінку
    // Кнопка неактивна, поки форма неправильна, але Enter у полі теж надсилає форму — перевіряємо ще раз
    if (!validation.isValid) {
      validation.touchAll();
      return;
    }
    // Надсилаємо саме введені значення: дата лишається рядком «РРРР-ММ-ДД», сервер перевірить ще раз
    mutation.mutate(form as RegisterInput);
  };

  // Загальна помилка (409 — email зайнятий, 429 тощо) — лише якщо сервер не вказав конкретних полів
  const formError =
    mutation.isError && Object.keys(apiFieldErrors(mutation.error)).length === 0
      ? errorMessage(mutation.error)
      : null;

  return (
    <form className="form" onSubmit={handleSubmit} onBlur={validation.handleBlur} noValidate>
      <Stepper current={1} />
      <div className="auth-head">
        <h1 className="auth-title">Створення акаунту</h1>
        <p className="auth-subtitle">
          Крок 1 з 3 · Вкажіть свої дані та придумайте пароль. Ми надішлемо код підтвердження.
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
      <Field
        label="Пароль"
        error={validation.errorFor('password')}
        hint="мін. 8 символів, літера та цифра"
        icon={<LockIcon />}
      >
        <PasswordInput
          name="password"
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
        />
      </Field>
      <Field
        label="Повторіть пароль"
        error={validation.errorFor('confirmPassword')}
        icon={<LockIcon />}
      >
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
        />
      </Field>
      <Field label="Ім'я" error={validation.errorFor('name')} icon={<UserIcon />}>
        <input
          className="input"
          name="name"
          autoComplete="given-name"
          value={form.name}
          onChange={handleChange}
        />
      </Field>
      <Field
        label="Дата народження"
        error={validation.errorFor('birthDate')}
        icon={<CalendarIcon />}
      >
        <input
          className="input"
          name="birthDate"
          type="date"
          value={form.birthDate}
          onChange={handleChange}
        />
      </Field>

      {/* Група радіокнопок — fieldset, бо label може належати лише одному полю.
          Самі radio лишаються (клавіатура, диктор), а вигляд кнопок дає клас segmented */}
      <fieldset className={validation.errorFor('gender') ? 'field has-error' : 'field'}>
        <legend>Стать</legend>
        <div className="segmented">
          <label>
            <input
              type="radio"
              name="gender"
              value="FEMALE"
              checked={form.gender === 'FEMALE'}
              onChange={handleChange}
            />
            Жінка
          </label>
          <label>
            <input
              type="radio"
              name="gender"
              value="MALE"
              checked={form.gender === 'MALE'}
              onChange={handleChange}
            />
            Чоловік
          </label>
        </div>
        {validation.errorFor('gender') && (
          <span className="field-error">{validation.errorFor('gender')}</span>
        )}
      </fieldset>

      {formError && <AlertError>{formError}</AlertError>}
      {/* ТЗ: кнопка підтвердження заблокована до коректного заповнення обов'язкових полів */}
      <button
        type="submit"
        className="btn primary block"
        disabled={!validation.isValid || mutation.isPending}
        aria-describedby={validation.isValid ? undefined : 'submit-hint'}
      >
        {mutation.isPending ? 'Надсилаємо…' : 'Продовжити'}
      </button>
      {!validation.isValid && (
        <p id="submit-hint" className="submit-hint">
          Кнопка стане активною після коректного заповнення всіх полів
        </p>
      )}

      <p className="form-footer">
        Вже є акаунт? <Link to="/login">Увійти</Link>
      </p>
    </form>
  );
}
