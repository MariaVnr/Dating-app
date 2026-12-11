import type { RecommendationSettings } from '@dating/shared';
import { AlertError } from '../../components/Field';
import { SearchIcon, SlidersIcon } from '../../components/icons';
import { useUpdateRecommendationSettings } from '../../hooks/recommendations';
import { errorMessage } from '../../utils/form';
import { expandSettings, settingsKey } from './settings';

/** Стан «Анкет поки немає» (макет 06c). */
export function EmptyFeed({
  settings,
  refreshing,
  onRefresh,
}: {
  settings: RecommendationSettings | undefined;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const update = useUpdateRecommendationSettings();
  const expanded = settings && expandSettings(settings);
  // Радіус уже 500 км, а вік 18–99 — розширювати нікуди
  const canExpand = expanded !== undefined && settingsKey(expanded) !== settingsKey(settings!);

  return (
    <section className="empty-feed" aria-labelledby="empty-title">
      <span className="empty-feed-icon" aria-hidden="true">
        <SearchIcon size={64} strokeWidth={1.6} />
      </span>
      <h2 id="empty-title" className="empty-feed-title">
        Анкет поки немає
      </h2>
      <p className="muted">
        Ви переглянули всі анкети, що відповідають вашим критеріям. Спробуйте розширити вік або
        відстань — або загляньте пізніше.
      </p>

      {update.isError && <AlertError>{errorMessage(update.error)}</AlertError>}

      <div className="empty-feed-actions">
        <button
          type="button"
          className="btn primary"
          disabled={!canExpand || update.isPending}
          // PUT зберігає ширші критерії, а хук після успіху сам перечитає /next
          onClick={() => expanded && update.mutate(expanded)}
        >
          <SlidersIcon />
          {update.isPending ? 'Розширюємо…' : 'Розширити критерії'}
        </button>
        <button type="button" className="btn" disabled={refreshing} onClick={onRefresh}>
          Оновити
        </button>
      </div>
    </section>
  );
}
