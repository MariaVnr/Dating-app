import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { createProfileSchema } from '@dating/shared';
import type { Me } from '../../api/auth';
import { AlertError } from '../../components/Field';
import { CheckIcon } from '../../components/icons';
import { PreferenceFields } from '../../components/profile-form/PreferenceFields';
import { ME_KEY } from '../../hooks/auth';
import { useCreateProfile } from '../../hooks/profile';
import { serverErrorText } from '../../utils/form';
import type { OnboardingForm } from './form';
import { OnboardingCard } from './OnboardingCard';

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
  const create = useCreateProfile();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Уся анкета (обидві частини) — та сама схема, що на сервері
  const result = createProfileSchema.safeParse(form);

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
      error={create.isError && <AlertError>{serverErrorText(create.error)}</AlertError>}
    >
      <PreferenceFields values={form} onChange={onChange} />
    </OnboardingCard>
  );
}
