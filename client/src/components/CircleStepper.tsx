import { Fragment } from 'react';
import { CheckIcon } from './icons';

const STEPS = ['Акаунт', 'Підтвердження', 'Анкета'];

/**
 * Степер із кружками для онбордингу: пройдені кроки — зелені з галочкою,
 * поточний — рожевий з номером, між кружками лінії (зелена — до пройденого кроку).
 */
export function CircleStepper({ current }: { current: number }) {
  return (
    <ol className="circle-stepper" aria-label="Кроки реєстрації">
      {STEPS.map((title, i) => {
        const step = i + 1;
        const state = step < current ? 'done' : step === current ? 'current' : 'todo';
        return (
          // Fragment — щоб лінія між кроками була окремим елементом списку без зайвої обгортки
          <Fragment key={title}>
            {i > 0 && (
              <li className={`circle-line ${state === 'todo' ? '' : 'done'}`} aria-hidden="true" />
            )}
            <li
              className={`circle-step ${state}`}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span className="circle">{state === 'done' ? <CheckIcon size={16} /> : step}</span>
              {/* На телефоні підписи пройдених кроків ховаємо лише візуально — диктор їх читає */}
              <span
                className={state === 'done' ? 'circle-label visually-hidden-sm' : 'circle-label'}
              >
                {title}
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
