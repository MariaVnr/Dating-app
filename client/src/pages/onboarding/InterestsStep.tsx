import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  createProfileSchema,
  DATING_GOAL_LABELS,
  DATING_GOALS,
  INTERESTS_MAX,
  INTERESTS_MIN,
  type DatingGoal,
  type Gender,
  type InterestView,
} from '@dating/shared';
import type { Me } from '../../api/auth';
import { AgeRange } from '../../components/AgeRange';
import { AlertError } from '../../components/Field';
import { CheckIcon, HeartIcon, MessageIcon, SparklesIcon, UsersIcon } from '../../components/icons';
import { ME_KEY } from '../../hooks/auth';
import { useCreateProfile, useInterests } from '../../hooks/profile';
import { apiFieldErrors, errorMessage } from '../../utils/form';
import type { OnboardingForm } from './form';
import { OnboardingCard } from './OnboardingCard';

/** Підпис та іконка для карток цілей (назви — DATING_GOAL_LABELS зі shared). */
const GOAL_DETAILS: Record<DatingGoal, { text: string; icon: ReactNode }> = {
  SERIOUS_RELATIONSHIP: { text: 'Шукаю партнера для довгих стосунків', icon: <HeartIcon /> },
  CASUAL_DATING: { text: 'Легкі зустрічі без зобовʼязань', icon: <SparklesIcon /> },
  FRIENDSHIP: { text: 'Нові друзі зі спільними інтересами', icon: <UsersIcon /> },
  COMMUNICATION: { text: 'Просто поговорити й познайомитись', icon: <MessageIcon /> },
};

/** «Кого шукаю»: значення радіокнопки → preferredGender (ALL — це null, «усі»). */
const SEEKING: { value: Gender | 'ALL'; label: string }[] = [
  { value: 'MALE', label: 'Чоловіків' },
  { value: 'FEMALE', label: 'Жінок' },
  { value: 'ALL', label: 'Усіх' },
];

/** Інтереси, згруповані за category; сервер уже відсортував їх за категорією й назвою. */
function groupByCategory(interests: InterestView[]): [string, InterestView[]][] {
  const groups = new Map<string, InterestView[]>(); // Map зберігає порядок додавання
  for (const interest of interests) {
    groups.set(interest.category, [...(groups.get(interest.category) ?? []), interest]);
  }
  return [...groups.entries()];
}

/** Частина 2 анкети (макет 04b): інтереси, мета знайомства, кого шукаю, вік партнера. */
export function InterestsStep({
  form,
  onChange,
  onBack,
}: {
  form: OnboardingForm;
  onChange: (patch: Partial<OnboardingForm>) => void;
  onBack: () => void;
}) {
  const interests = useInterests();
  const create = useCreateProfile();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Уся анкета (обидві частини) — та сама схема, що на сервері
  const result = createProfileSchema.safeParse(form);
  const selected = form.interestIds;

  const toggleInterest = (id: number) =>
    onChange({
      interestIds: selected.includes(id)
        ? selected.filter((x) => x !== id)
        : [...selected, id].slice(0, INTERESTS_MAX), // більше 15 не додаємо
    });

  const handleSubmit = () => {
    if (!result.success) return;
    create.mutate(result.data, {
      onSuccess: () => {
        // Одразу позначаємо в кеші, що анкета є: інакше RequireProfile на /feed ще бачив би
        // старе hasProfile: false і повернув би сюди, доки /auth/me не перечитається
        queryClient.setQueryData<Me>(ME_KEY, (me) => me && { ...me, hasProfile: true });
        navigate('/feed', { replace: true });
      },
    });
  };

  // Помилка сервера: перша помилка поля (напр. «Невідомий інтерес») або загальний текст
  const serverError = create.isError
    ? (Object.values(apiFieldErrors(create.error))[0] ?? errorMessage(create.error))
    : null;

  return (
    <OnboardingCard
      part={2}
      title="Інтереси та цілі знайомства"
      subtitle="Ці відповіді формують ваші стартові рекомендації. Змінити їх можна будь-коли у профілі."
      onBack={onBack}
      onSubmit={handleSubmit}
      submitLabel={
        create.isPending ? (
          'Зберігаємо…'
        ) : (
          <>
            <CheckIcon size={18} /> Завершити
          </>
        )
      }
      submitDisabled={!result.success || create.isPending}
      error={serverError && <AlertError>{serverError}</AlertError>}
    >
      <fieldset className="onb-section">
        <legend className="onb-section-title">
          Оберіть інтереси (мінімум {INTERESTS_MIN}) ·{' '}
          <span className={selected.length >= INTERESTS_MIN ? 'count-ok' : 'muted'}>
            обрано {selected.length}
          </span>
          {selected.length >= INTERESTS_MAX && (
            <span className="muted"> · максимум {INTERESTS_MAX}</span>
          )}
        </legend>
        {interests.isPending && <p className="muted">Завантаження інтересів…</p>}
        {interests.isError && <AlertError>{errorMessage(interests.error)}</AlertError>}
        {interests.data &&
          groupByCategory(interests.data).map(([category, items]) => (
            <div key={category} className="chip-group">
              <p className="chip-category">{category}</p>
              <div className="chips">
                {items.map((interest) => {
                  const checked = selected.includes(interest.id);
                  return (
                    <label key={interest.id} className="chip">
                      <input
                        type="checkbox"
                        checked={checked}
                        // Досягли 15 — невибрані чіпи неактивні, вибрані можна зняти
                        disabled={!checked && selected.length >= INTERESTS_MAX}
                        onChange={() => toggleInterest(interest.id)}
                      />
                      {interest.name}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
      </fieldset>

      <fieldset className="onb-section">
        <legend className="onb-section-title">Мета знайомства</legend>
        <div className="goal-grid">
          {DATING_GOALS.map((goal) => (
            <label key={goal} className="goal-card">
              <input
                type="radio"
                name="goal"
                value={goal}
                checked={form.goal === goal}
                onChange={() => onChange({ goal })}
              />
              <span className="goal-icon">{GOAL_DETAILS[goal].icon}</span>
              <b>{DATING_GOAL_LABELS[goal]}</b>
              <small>{GOAL_DETAILS[goal].text}</small>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="onb-row-2">
        <fieldset className="onb-section">
          <legend className="onb-section-title">Кого шукаю</legend>
          <div className="segmented">
            {SEEKING.map(({ value, label }) => (
              <label key={value}>
                <input
                  type="radio"
                  name="preferredGender"
                  value={value}
                  checked={(form.preferredGender ?? 'ALL') === value}
                  onChange={() => onChange({ preferredGender: value === 'ALL' ? null : value })}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="onb-section">
          <legend className="onb-section-title">
            Вік партнера:{' '}
            <b>
              {form.ageMin} – {form.ageMax}
            </b>
          </legend>
          <AgeRange
            min={form.ageMin}
            max={form.ageMax}
            onChange={(ageMin, ageMax) => onChange({ ageMin, ageMax })}
          />
        </fieldset>
      </div>
    </OnboardingCard>
  );
}
