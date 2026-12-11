import { useEffect, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import {
  CheckIcon,
  HeartIcon,
  HeartOutlineIcon,
  MapPinIcon,
  MessageIcon,
  ShieldIcon,
  SlidersIcon,
  SparklesIcon,
  UserIcon,
  UsersIcon,
  XIcon,
} from '../components/icons';
import { useMe } from '../hooks/auth';
import { useAuthStore } from '../store/auth';
import { homePathFor } from '../utils/home-path';

const STEPS: { title: string; text: string; icon: ReactNode }[] = [
  {
    title: '1. Створіть анкету',
    text: 'Розкажіть про себе, додайте фото, інтереси та мету знайомства - це основа для підбору.',
    icon: <UserIcon size={24} />,
  },
  {
    title: '2. Отримуйте рекомендації',
    text: 'Система підбирає профілі за інтересами, місцем розташування та цілями. Ви ставите «Лайк» або «Пропустити».',
    icon: <SparklesIcon size={24} />,
  },
  {
    title: '3. Метч і чат',
    text: 'Коли симпатія взаємна, створюється пара і відкривається чат для спілкування.',
    icon: <MessageIcon size={24} />,
  },
];

const FEATURES: { title: string; text: string; icon: ReactNode }[] = [
  {
    title: 'Ви керуєте підбором',
    text: 'Налаштуйте, що важливіше: інтереси, локація чи цілі.',
    icon: <SlidersIcon size={24} />,
  },
  {
    title: 'Розумні рекомендації',
    text: 'Гібридний алгоритм вчиться на ваших лайках.',
    icon: <SparklesIcon size={24} />,
  },
  {
    title: 'Безпека',
    text: 'OTP-верифікація, скарги та модерація профілів.',
    icon: <ShieldIcon size={24} />,
  },
  {
    title: 'Все безкоштовно',
    text: 'Жодних преміум-підписок і прихованих лайків.',
    icon: <HeartOutlineIcon size={24} />,
  },
];

function useScrollToHash() {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }, [hash, key]);
}

/** UC-03: головна сторінка для гостя  */
export function HomePage() {
  const token = useAuthStore((s) => s.token);
  const me = useMe();
  useScrollToHash();

  // Увійшов — одразу на свою стартову сторінку; поки /auth/me вантажиться — нічого не показуємо,
  // щоб лендинг не «блимнув». Помилка мережі — показуємо лендинг (401 сам розлогінить).
  if (token && me.data) return <Navigate to={homePathFor(me.data)} replace />;
  if (token && me.isPending) return null;

  return (
    <>
      <section className="landing-hero" aria-labelledby="hero-title">
        <div className="site-container landing-hero-inner">
          <div className="landing-hero-text">
            <span className="landing-pill">
              <SparklesIcon size={14} />
              Рекомендації на основі ваших інтересів
            </span>
            <h1 id="hero-title" className="landing-title">
              Знайомства, де збіг - не випадковість
            </h1>
            <p className="landing-lead">
              Наша рекомендаційна система аналізує інтереси, локацію та цілі знайомства, щоб
              показувати лише тих, з ким вам справді буде цікаво.
            </p>
            <div className="landing-cta">
              <Link to="/register" className="btn primary landing-btn">
                <HeartIcon />
                Почати знайомство
              </Link>
              <Link to="/login" className="btn landing-btn">
                Вже маю акаунт
              </Link>
            </div>
            <ul className="landing-trust">
              <li>
                <ShieldIcon />
                Верифікація e-mail
              </li>
              <li>
                <CheckIcon />
                Усі функції безкоштовні
              </li>
              <li>
                <UsersIcon />
                Модерація профілів
              </li>
            </ul>
          </div>

          {}
          <div className="landing-preview" aria-hidden="true">
            <div className="landing-preview-back" />
            <div className="landing-preview-card">
              <div className="landing-preview-photo">
                <span className="landing-preview-badge">
                  <SparklesIcon size={14} />
                  92% збіг
                </span>
                <span className="landing-preview-head" />
                <span className="landing-preview-body" />
              </div>
              <p className="landing-preview-name">Олена, 24</p>
              <p className="landing-preview-place">
                <MapPinIcon size={16} />
                Київ · 3 км
              </p>
              <div className="landing-preview-tags">
                <span className="common">Подорожі</span>
                <span className="common">Кава</span>
                <span>Йога</span>
              </div>
            </div>
            <span className="landing-preview-btn skip">
              <XIcon size={24} />
            </span>
            <span className="landing-preview-btn like">
              <HeartIcon size={30} />
            </span>
          </div>
        </div>
      </section>

      <section id="how" className="landing-section" aria-labelledby="how-title">
        <div className="site-container">
          <h2 id="how-title" className="landing-h2">
            Як це працює
          </h2>
          <p className="landing-sub">Три кроки від реєстрації до першої розмови</p>
          <ol className="landing-steps">
            {STEPS.map((step) => (
              <li key={step.title} className="landing-step">
                <span className="landing-icon" aria-hidden="true">
                  {step.icon}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className="landing-section" aria-labelledby="features-title">
        <div className="site-container">
          <div className="landing-features">
            <h2 id="features-title" className="landing-h2">
              Чому SparkMatch
            </h2>
            <p className="landing-sub">Ми виправили те, що дратує в класичних сайтах знайомств</p>
            <ul className="landing-feature-list">
              {FEATURES.map((f) => (
                <li key={f.title}>
                  <span className="landing-icon small" aria-hidden="true">
                    {f.icon}
                  </span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="landing-section landing-final" aria-labelledby="final-title">
        <div className="site-container">
          <h2 id="final-title" className="landing-h2">
            Готові знайти свою людину?
          </h2>
          <Link to="/register" className="btn primary landing-btn">
            Зареєструватися безкоштовно
          </Link>
        </div>
      </section>
    </>
  );
}
