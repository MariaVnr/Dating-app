import { DocPage } from './DocPage';

/** Правила спільноти — що можна, чого не можна і що буде за порушення. */
export function RulesPage() {
  return (
    <DocPage
      title="Правила спільноти"
      intro="Ці правила допомагають, щоб знайомства в SparkMatch були безпечними й приємними для всіх."
    >
      <section aria-labelledby="rules-honest">
        <h2 id="rules-honest">Будьте собою</h2>
        <ul>
          <li>Використовуйте лише власні справжні фото.</li>
          <li>Вказуйте правдиві дані: ім&apos;я, вік, місто.</li>
        </ul>
      </section>

      <section aria-labelledby="rules-respect">
        <h2 id="rules-respect">Поважайте інших</h2>
        <ul>
          <li>Ставтеся до інших з повагою - без образ.</li>
        </ul>
      </section>

      <section aria-labelledby="rules-forbidden">
        <h2 id="rules-forbidden">Заборонено</h2>
        <ul>
          <li>Спам і реклама.</li>
          <li>Неприйнятний контент: оголені чи жорстокі зображення, мова ворожнечі.</li>
        </ul>
      </section>

      <section aria-labelledby="rules-violations">
        <h2 id="rules-violations">Що буде за порушення</h2>
        <ol>
          <li>Будь-хто може поскаржитися на анкету.</li>
          <li>Скаргу розглядає модератор.</li>
          <li>Якщо порушення підтвердиться, акаунт блокують.</li>
        </ol>
      </section>
    </DocPage>
  );
}
