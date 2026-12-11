import type { ChangeEvent } from 'react';
import { BIO_MAX, profileBasicsSchema, UA_CITIES } from '@dating/shared';
import type { Me } from '../../api/auth';
import { Field } from '../../components/Field';
import { CalendarIcon, MapPinIcon, UserIcon } from '../../components/icons';
import { PhotoGrid } from '../../components/PhotoGrid';
import { useMyPhotos } from '../../hooks/profile';
import { useFormValidation } from '../../hooks/useFormValidation';
import type { OnboardingForm } from './form';
import { OnboardingCard } from './OnboardingCard';

const GENDER_LABELS = { FEMALE: 'Жінка', MALE: 'Чоловік' } as const;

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

  // name елемента збігається з ключем у form, як на сторінці реєстрації
  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => onChange({ [e.target.name]: e.target.value } as Partial<OnboardingForm>);

  return (
    <OnboardingCard
      part={1}
      title="Розкажіть про себе"
      subtitle="Ці дані побачать інші користувачі. Поля з * обов'язкові."
      onBlur={validation.handleBlur}
      onSubmit={() => (canContinue ? onNext() : validation.touchAll())}
      submitLabel="Далі →"
      submitDisabled={!canContinue}
    >
      <div className="onb-columns">
        <div className="onb-fields">
          <Field label="Ім'я *" error={validation.errorFor('name')} icon={<UserIcon />}>
            <input
              className="input"
              name="name"
              autoComplete="given-name"
              value={form.name}
              onChange={handleChange}
            />
          </Field>

          {/* Дата народження і стать — з реєстрації, тут лише показуємо (сервер їх не приймає) */}
          <div className="onb-row">
            <Field label="Дата народження" icon={<CalendarIcon />}>
              <input
                className="input"
                value={new Date(me.birthDate).toLocaleDateString('uk-UA', { timeZone: 'UTC' })}
                disabled
              />
            </Field>
            <Field label="Стать" icon={<UserIcon />}>
              <input className="input" value={GENDER_LABELS[me.gender]} disabled />
            </Field>
          </div>

          <Field label="Місто *" error={validation.errorFor('city')} icon={<MapPinIcon />}>
            <select className="input" name="city" value={form.city} onChange={handleChange}>
              <option value="" disabled>
                Оберіть місто
              </option>
              {UA_CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Про себе"
            error={validation.errorFor('bio')}
            hint={`${form.bio.length} / ${BIO_MAX} символів`}
          >
            <textarea
              className="input textarea"
              name="bio"
              rows={5}
              maxLength={BIO_MAX} // браузер не дасть ввести більше — лічильник не перевищить ліміт
              placeholder="Кілька слів про себе, захоплення, чого шукаєте"
              value={form.bio}
              onChange={handleChange}
            />
          </Field>
        </div>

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
