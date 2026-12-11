import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import type { Me } from '../../api/auth';
import { CircleStepper } from '../../components/CircleStepper';
import { Logo } from '../../components/Logo';
import { useLogout, useMe } from '../../hooks/auth';
import { BasicsStep } from './BasicsStep';
import { initialForm, type OnboardingForm } from './form';
import { InterestsStep } from './InterestsStep';
import { homePathFor } from '../../utils/home-path';

/**
 * UC-15: створення анкети в дві частини (/onboarding). Маршрут уже під RequireAuth,
 * тож me завантажено. З анкетою тут робити нічого — ведемо до рекомендацій.
 */
export function OnboardingPage() {
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();

  if (!me.data) return null; // RequireAuth показує «Завантаження…», сюди не дійде
  // Адміністратор анкету не створює (→ /admin); з анкетою тут теж нема чого робити (→ /feed)
  if (me.data.role === 'ADMIN' || me.data.hasProfile) {
    return <Navigate to={homePathFor(me.data)} replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <>
      <header className="header">
        <Logo />
        <button className="btn-outline" onClick={handleLogout}>
          Вийти
        </button>
      </header>
      <main className="onb-main">
        <CircleStepper current={3} />
        <OnboardingForms me={me.data} />
      </main>
    </>
  );
}

/**
 * Окремий компонент, бо початковий стан будується з me: useState(() => ...) виконує
 * функцію лише раз, при першому рендері. Дані обох частин живуть тут, тому «Назад» їх не втрачає.
 */
function OnboardingForms({ me }: { me: Me }) {
  const [form, setForm] = useState<OnboardingForm>(() => initialForm(me));
  const [part, setPart] = useState<1 | 2>(1);

  const update = (patch: Partial<OnboardingForm>) => setForm((f) => ({ ...f, ...patch }));

  return part === 1 ? (
    <BasicsStep me={me} form={form} onChange={update} onNext={() => setPart(2)} />
  ) : (
    <InterestsStep form={form} onChange={update} onBack={() => setPart(1)} />
  );
}
