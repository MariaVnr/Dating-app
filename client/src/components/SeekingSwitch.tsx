import type { Gender } from '@dating/shared';

const SEEKING: { value: Gender | 'ALL'; label: string }[] = [
  { value: 'MALE', label: 'Чоловіків' },
  { value: 'FEMALE', label: 'Жінок' },
  { value: 'ALL', label: 'Усіх' },
];

export function SeekingSwitch({
  value,
  onChange,
}: {
  value: Gender | null;
  onChange: (value: Gender | null) => void;
}) {
  return (
    <div className="segmented">
      {SEEKING.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name="preferredGender"
            value={option.value}
            checked={(value ?? 'ALL') === option.value}
            onChange={() => onChange(option.value === 'ALL' ? null : option.value)}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
