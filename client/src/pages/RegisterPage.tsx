import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { registerSchema, type RegisterInput } from '@dating/shared';
import { register } from '../api/auth';
import { AlertError, Field, PasswordInput } from '../components/Field';
import { CalendarIcon, LockIcon, MailIcon, UserIcon } from '../components/icons';
import { Stepper } from '../components/Stepper';
import { apiFieldErrors, errorMessage, zodFieldErrors, type FieldErrors } from '../utils/form';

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
  const [errors, setErrors] = useState<FieldErrors>({});
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: register,
    // email у відповіді вже нормалізований сервером (без пробілів, малими літерами)
    onSuccess: ({ email }) =>
      navigate(`/verify?email=${encodeURIComponent(email)}`, { state: { codeSent: true } }),
    onError: (error) => setErrors(apiFieldErrors(error)),
  });

  // Одна функція на всі поля: name елемента збігається з ключем у form
  const handleChange = (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault(); // без цього браузер перезавантажив би сторінку
    // Та сама схема, що й на сервері: помилки видно одразу, без запиту
    const result = registerSchema.safeParse(form);
    if (!result.success) {
      setErrors(zodFieldErrors(result.error));
      return;
    }
    setErrors({});
    // Надсилаємо саме введені значення: дата лишається рядком «РРРР-ММ-ДД», сервер перевірить ще раз
    mutation.mutate(form as RegisterInput);
  };

  // Загальна помилка (409 — email зайнятий, 429 тощо) — лише якщо сервер не вказав конкретних полів
  const formError =
    mutation.isError && Object.keys(apiFieldErrors(mutation.error)).length === 0
      ? errorMessage(mutation.error)
      : null;

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <Stepper current={1} />
      <div className="auth-head">
        <h1 className="auth-title">Створення акаунту</h1>
        <p className="auth-subtitle">
          Крок 1 з 3 · Вкажіть свої дані та придумайте пароль. Ми надішлемо код підтвердження.
        </p>
      </div>

      <Field label="Електронна пошта" error={errors.email} icon={<MailIcon />}>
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
        error={errors.password}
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
      <Field label="Повторіть пароль" error={errors.confirmPassword} icon={<LockIcon />}>
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
        />
      </Field>
      <Field label="Ім'я" error={errors.name} icon={<UserIcon />}>
        <input
          className="input"
          name="name"
          autoComplete="given-name"
          value={form.name}
          onChange={handleChange}
        />
      </Field>
      <Field label="Дата народження" error={errors.birthDate} icon={<CalendarIcon />}>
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
      <fieldset className={errors.gender ? 'field has-error' : 'field'}>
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
        {errors.gender && <span className="field-error">{errors.gender}</span>}
      </fieldset>

      {formError && <AlertError>{formError}</AlertError>}
      <button type="submit" className="btn primary block" disabled={mutation.isPending}>
        {mutation.isPending ? 'Надсилаємо…' : 'Продовжити'}
      </button>

      <p className="form-footer">
        Вже є акаунт? <Link to="/login">Увійти</Link>
      </p>
    </form>
  );
}
