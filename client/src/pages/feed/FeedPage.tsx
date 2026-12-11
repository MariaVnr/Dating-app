import { useEffect, useRef, useState } from 'react';
import { plural, type InteractionType } from '@dating/shared';
import { AlertError } from '../../components/Field';
import { HeartIcon, SlidersIcon, SparklesIcon, XIcon } from '../../components/icons';
import {
  useNextRecommendation,
  useRateProfile,
  useRecommendationSettings,
} from '../../hooks/recommendations';
import { errorMessage } from '../../utils/form';
import { CriteriaPanel } from './CriteriaPanel';
import { EmptyFeed } from './EmptyFeed';
import { commonNames, MatchDialog, type NewMatch } from './MatchDialog';
import { ProfileCard } from './ProfileCard';
import { settingsKey } from './settings';

const isFormControl = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLSelectElement ||
  target instanceof HTMLTextAreaElement;

/** UC-05, UC-07, UC-17: стрічка рекомендацій (макети 06, 06b, 06c, M-06). */
export function FeedPage() {
  const next = useNextRecommendation();
  const settings = useRecommendationSettings();
  const rate = useRateProfile();
  const [match, setMatch] = useState<NewMatch | null>(null);
  const [criteriaOpen, setCriteriaOpen] = useState(false); // лише на телефоні

  const card = next.data?.card ?? null;
  const remaining = next.data?.remaining ?? 0;
  // Поки йде оцінка або вантажиться наступна анкета — кнопки неактивні (щоб не оцінити двічі)
  const busy = rate.isPending || next.isFetching;

  const ratingRef = useRef(false);

  const handleRate = (type: InteractionType) => {
    if (!card || busy || ratingRef.current) return;
    ratingRef.current = true;
    rate
      .mutateAsync({ toUserId: card.userId, type })
      .then((result) => result.matched && setMatch({ result, commonInterests: commonNames(card) }))
      .catch(() => undefined)
      .finally(() => {
        ratingRef.current = false;
      });
  };

  const cardId = card?.userId;
  const { reset: resetRate } = rate;
  useEffect(() => resetRate(), [cardId, resetRate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.repeat) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || isFormControl(e.target)) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      handleRate(e.key === 'ArrowRight' ? 'LIKE' : 'SKIP');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const subtitle = card
    ? `Підібрано за вашими інтересами, локацією та цілями${
        remaining > 0
          ? ` · ще ${remaining} ${plural(remaining, 'анкета', 'анкети', 'анкет')} у черзі`
          : ''
      }`
    : next.isSuccess
      ? 'Черга рекомендацій порожня'
      : '';

  return (
    <div className="feed-page">
      <div className="feed-head">
        <div>
          <h1 className="feed-title">Рекомендації для вас</h1>
          {subtitle && <p className="feed-subtitle">{subtitle}</p>}
        </div>
        <button
          type="button"
          className="feed-criteria-toggle"
          aria-expanded={criteriaOpen}
          aria-controls="feed-criteria"
          onClick={() => setCriteriaOpen(!criteriaOpen)}
        >
          <SlidersIcon />
          {/* На вузькому екрані підпис прихований (лишається іконка, як у M-06), але диктор його читає */}
          <span className="feed-criteria-label">Критерії</span>
        </button>
      </div>

      <div className="feed-grid">
        <div className="feed-main">
          {next.isPending && <p className="muted">Підбираємо анкети…</p>}
          {next.isError && <AlertError>{errorMessage(next.error)}</AlertError>}

          {card && (
            <>
              <ProfileCard key={card.userId} card={card} />
              <div className="feed-actions">
                <button
                  type="button"
                  className="feed-btn skip"
                  aria-label="Пропустити (клавіша стрілка вліво)"
                  title="Пропустити (клавіша стрілка вліво)"
                  disabled={busy}
                  onClick={() => handleRate('SKIP')}
                >
                  <XIcon size={28} strokeWidth={2.6} />
                </button>
                <button
                  type="button"
                  className="feed-btn like"
                  aria-label="Лайк (клавіша стрілка вправо)"
                  title="Лайк (клавіша стрілка вправо)"
                  disabled={busy}
                  onClick={() => handleRate('LIKE')}
                >
                  <HeartIcon size={36} />
                </button>
              </div>
            </>
          )}
          {rate.isError && <AlertError>{errorMessage(rate.error)}</AlertError>}

          {next.isSuccess && !card && (
            <EmptyFeed
              settings={settings.data}
              refreshing={next.isFetching}
              onRefresh={() => next.refetch()}
            />
          )}
        </div>

        <aside
          id="feed-criteria"
          className={criteriaOpen ? 'feed-criteria open' : 'feed-criteria'}
          aria-label="Критерії підбору"
        >
          {settings.data && (
            <CriteriaPanel
              key={settingsKey(settings.data)}
              saved={settings.data}
              onApplied={() => setCriteriaOpen(false)}
            />
          )}
          {settings.isPending && <p className="muted">Завантаження критеріїв…</p>}
          {settings.isError && <AlertError>{errorMessage(settings.error)}</AlertError>}
        </aside>

        {card && card.reasons.length > 0 && (
          <aside className="feed-reasons" aria-labelledby="reasons-title">
            <SparklesIcon size={24} />
            <div>
              <h2 id="reasons-title" className="feed-reasons-title">
                Чому ця анкета?
              </h2>
              <ul>
                {card.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          </aside>
        )}
      </div>

      <MatchDialog match={match} onClose={() => setMatch(null)} />
    </div>
  );
}
