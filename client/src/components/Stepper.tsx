const STEPS = ['Акаунт', 'Підтвердження', 'Анкета'];

/**
 * Індикатор кроків реєстрації. current — номер поточного кроку (з 1).
 * Кроки до нього — пройдені (зелені), сам він — рожевий, далі — сірі.
 */
export function Stepper({ current }: { current: number }) {
  return (
    <ol className="stepper" aria-label="Кроки реєстрації">
      {STEPS.map((title, i) => {
        const step = i + 1;
        const state = step < current ? 'done' : step === current ? 'current' : 'todo';
        return (
          <li
            key={title}
            className={`stepper-step ${state}`}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            {step}. {title}
          </li>
        );
      })}
    </ol>
  );
}
