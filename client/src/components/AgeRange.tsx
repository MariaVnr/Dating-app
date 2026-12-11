import type { CSSProperties } from 'react';
import { PARTNER_AGE_MAX, PARTNER_AGE_MIN } from '@dating/shared';

/** Положення значення на шкалі у відсотках (18 → 0 %, 99 → 100 %). */
const percent = (v: number) => ((v - PARTNER_AGE_MIN) / (PARTNER_AGE_MAX - PARTNER_AGE_MIN)) * 100;

/**
 * Діапазон віку з двома повзунками на одній шкалі. Це два звичайні input type=range,
 * накладені один на одного: клавіатура й екранний диктор працюють як зі стандартними.
 * Межі не можуть «перескочити» одна одну: мінімум не більший за максимум.
 */
export function AgeRange({
  min,
  max,
  onChange,
}: {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}) {
  // CSS-змінні --from і --to малюють рожевий відрізок між повзунками (див. .age-range::after)
  const style = { '--from': `${percent(min)}%`, '--to': `${percent(max)}%` } as CSSProperties;

  return (
    <div className="age-range" style={style}>
      <input
        type="range"
        min={PARTNER_AGE_MIN}
        max={PARTNER_AGE_MAX}
        value={min}
        aria-label="Мінімальний вік партнера"
        onChange={(e) => onChange(Math.min(Number(e.target.value), max), max)}
      />
      <input
        type="range"
        min={PARTNER_AGE_MIN}
        max={PARTNER_AGE_MAX}
        value={max}
        aria-label="Максимальний вік партнера"
        onChange={(e) => onChange(min, Math.max(Number(e.target.value), min))}
      />
    </div>
  );
}
