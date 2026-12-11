import type { ChangeEvent } from 'react';
import { BIO_MAX, UA_CITIES, type Gender } from '@dating/shared';
import { Field } from '../Field';
import { CalendarIcon, MapPinIcon, UserIcon } from '../icons';
import type { ProfileFormValues } from './values';

const GENDER_LABELS: Record<Gender, string> = { FEMALE: 'Жінка', MALE: 'Чоловік' };

/**
 * «Особисті дані»: ім'я, місто, «про себе» можна змінювати; дата народження і стать —
 * з реєстрації, лише показуємо (сервер їх в анкеті не приймає).
 * Спільні для створення анкети (частина 1) і сторінки «Мій профіль».
 */
export function PersonalFields({
  values,
  birthDate,
  gender,
  onChange,
  errorFor,
}: {
  values: Pick<ProfileFormValues, 'name' | 'city' | 'bio'>;
  /** Дата народження: «РРРР-ММ-ДД» або ISO-рядок — обидва розуміє new Date(). */
  birthDate: string;
  gender: Gender;
  onChange: (patch: Partial<ProfileFormValues>) => void;
  errorFor: (field: string) => string | undefined;
}) {
  // name елемента збігається з ключем у формі
  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => onChange({ [e.target.name]: e.target.value } as Partial<ProfileFormValues>);

  return (
    <div className="onb-fields">
      <Field label="Ім'я *" error={errorFor('name')} icon={<UserIcon />}>
        <input
          className="input"
          name="name"
          autoComplete="given-name"
          value={values.name}
          onChange={handleChange}
        />
      </Field>

      <div className="onb-row">
        <Field label="Дата народження" icon={<CalendarIcon />}>
          <input
            className="input"
            // timeZone UTC: дата зберігається як північ UTC, інакше в деяких поясах — попередній день
            value={new Date(birthDate).toLocaleDateString('uk-UA', { timeZone: 'UTC' })}
            disabled
          />
        </Field>
        <Field label="Стать" icon={<UserIcon />}>
          <input className="input" value={GENDER_LABELS[gender]} disabled />
        </Field>
      </div>

      <Field label="Місто *" error={errorFor('city')} icon={<MapPinIcon />}>
        <select className="input" name="city" value={values.city} onChange={handleChange}>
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
        error={errorFor('bio')}
        hint={`${values.bio.length} / ${BIO_MAX} символів`}
      >
        <textarea
          className="input textarea"
          name="bio"
          rows={5}
          maxLength={BIO_MAX} // браузер не дасть ввести більше — лічильник не перевищить ліміт
          placeholder="Кілька слів про себе, захоплення, чого шукаєте"
          value={values.bio}
          onChange={handleChange}
        />
      </Field>
    </div>
  );
}
