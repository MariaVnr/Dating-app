import { profileBasicsSchema } from '@dating/shared';
import type { Me } from '../../api/auth';
import { PhotoGrid } from '../../components/PhotoGrid';
import { PersonalFields } from '../../components/profile-form/PersonalFields';
import { useMyPhotos } from '../../hooks/profile';
import { useFormValidation } from '../../hooks/useFormValidation';
import type { OnboardingForm } from './form';
import { OnboardingCard } from './OnboardingCard';

/** Частина 1 анкети (макет 04a): ім'я, місто, «про себе» і фото. */
export function BasicsStep({
  me,
  form,
  onChange,
  onNext,
}: {
  me: Me;
  form: OnboardingForm;
  onChange: (patch: Partial<OnboardingForm>) => void;
  onNext: () => void;
}) {
  const validation = useFormValidation(profileBasicsSchema, {
    name: form.name,
    city: form.city,
    bio: form.bio,
  });
  const photos = useMyPhotos();
  // «Далі» — коли поля частини 1 правильні і завантажено хоча б одне фото
  const canContinue = validation.isValid && (photos.data?.length ?? 0) > 0;

  return (
    <OnboardingCard
      part={1}
      title="Розкажіть про себе"
      subtitle="Ці дані побачать інші користувачі. Поля з * обов'язкові."
      onBlur={validation.handleBlur}
      onSubmit={() => (canContinue ? onNext() : validation.touchAll())}
      submitLabel="Далі ->"
      submitDisabled={!canContinue}
    >
      <div className="onb-columns">
        <PersonalFields
          values={form}
          birthDate={me.birthDate}
          gender={me.gender}
          onChange={onChange}
          errorFor={validation.errorFor}
        />

        <section className="onb-photos" aria-labelledby="photos-title">
          <h2 id="photos-title" className="field-label">
            Фотографії * <span className="muted">(мінімум 1, до 6)</span>
          </h2>
          <PhotoGrid />
        </section>
      </div>
    </OnboardingCard>
  );
}
