import { useState, type CSSProperties, type FormEvent } from 'react';
import {
  DISTANCE_MAX_KM,
  DISTANCE_MIN_KM,
  recommendationSettingsSchema,
  type ImportanceSettings,
  type RecommendationSettings,
} from '@dating/shared';
import { AgeRange } from '../../components/AgeRange';
import { AlertError } from '../../components/Field';
import { SeekingSwitch } from '../../components/SeekingSwitch';
import { SlidersIcon } from '../../components/icons';
import { useUpdateRecommendationSettings } from '../../hooks/recommendations';
import { useFormValidation } from '../../hooks/useFormValidation';
import { serverErrorText } from '../../utils/form';
import { settingsKey } from './settings';

const IMPORTANCE: { key: keyof ImportanceSettings; label: string }[] = [
  { key: 'interests', label: 'Інтереси' },
  { key: 'goal', label: 'Цілі знайомства' },
  { key: 'distance', label: 'Локація' },
];

function Range({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const style = { '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties;
  return (
    <input
      type="range"
      className="range"
      style={style}
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export function CriteriaPanel({
  saved,
  onApplied,
}: {
  saved: RecommendationSettings;
  onApplied: () => void;
}) {
  const [form, setForm] = useState<RecommendationSettings>(saved);
  const validation = useFormValidation(recommendationSettingsSchema, form);
  const update = useUpdateRecommendationSettings();

  const hasChanges = settingsKey(form) !== settingsKey(saved);
  const canApply = validation.isValid && hasChanges && !update.isPending;

  const change = (patch: Partial<RecommendationSettings>) => {
    setForm((f) => ({ ...f, ...patch }));
    update.reset();
  };
  const changeImportance = (key: keyof ImportanceSettings, value: number) =>
    change({ importance: { ...form.importance, [key]: value } });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (canApply) update.mutate(form, { onSuccess: onApplied });
  };

  // Повзунки не «залишають» поле, тому помилку показуємо одразу, а не після blur
  const formError = validation.errors.importance ?? validation.errors.ageMax;

  return (
    <form className="criteria" onSubmit={submit} aria-labelledby="criteria-title">
      <div className="criteria-head">
        <h2 id="criteria-title" className="criteria-title">
          <SlidersIcon size={22} />
          Критерії підбору
        </h2>
        <p className="muted small">Вкажіть, що для вас важливіше</p>
      </div>

      {IMPORTANCE.map(({ key, label }) => (
        <div key={key} className="criteria-row">
          <div className="criteria-label">
            <span>{label}</span>
            <b className="criteria-percent">{form.importance[key]}%</b>
          </div>
          <Range
            label={`Важливість: ${label}`}
            value={form.importance[key]}
            min={0}
            max={100}
            step={5}
            onChange={(value) => changeImportance(key, value)}
          />
        </div>
      ))}

      <hr className="criteria-divider" />

      <fieldset className="criteria-row">
        <legend className="criteria-label">Кого шукаю</legend>
        <SeekingSwitch
          value={form.preferredGender}
          onChange={(preferredGender) => change({ preferredGender })}
        />
      </fieldset>

      <div className="criteria-row">
        <div className="criteria-label">
          <span>Вік</span>
          <b>
            {form.ageMin} – {form.ageMax}
          </b>
        </div>
        <AgeRange
          min={form.ageMin}
          max={form.ageMax}
          onChange={(ageMin, ageMax) => change({ ageMin, ageMax })}
        />
      </div>

      <div className="criteria-row">
        <div className="criteria-label">
          <span>Відстань</span>
          <b>до {form.maxDistanceKm} км</b>
        </div>
        <Range
          label="Відстань пошуку, км"
          value={form.maxDistanceKm}
          min={DISTANCE_MIN_KM}
          max={DISTANCE_MAX_KM}
          step={10}
          onChange={(maxDistanceKm) => change({ maxDistanceKm })}
        />
      </div>

      {formError && <p className="field-error">{formError}</p>}
      {update.isError && <AlertError>{serverErrorText(update.error)}</AlertError>}

      <button type="submit" className="btn primary block" disabled={!canApply}>
        {update.isPending ? 'Застосовуємо…' : 'Застосувати'}
      </button>
    </form>
  );
}
