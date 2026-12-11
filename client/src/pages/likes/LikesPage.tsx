import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { plural, type LikeReceived } from '@dating/shared';
import { AlertError } from '../../components/Field';
import { HeartIcon, HeartOutlineIcon, SparklesIcon } from '../../components/icons';
import { useRateProfile, useReceivedLikes } from '../../hooks/recommendations';
import { errorMessage } from '../../utils/form';
import { MatchDialog, type NewMatch } from '../feed/MatchDialog';

type Filter = 'all' | 'new';

/** UC-14: отримані лайки (макет 08). */
export function LikesPage() {
  const likes = useReceivedLikes();
  const rate = useRateProfile();
  const [filter, setFilter] = useState<Filter>('all');
  const [match, setMatch] = useState<NewMatch | null>(null);
  const ratingRef = useRef(false);

  const items = likes.data?.items ?? [];
  const total = likes.data?.total ?? 0;
  const newCount = likes.data?.newCount ?? 0;
  const shown = filter === 'new' ? items.filter((i) => i.isNew) : items;

  /** Лайк у відповідь: сервер створює пару; після оновлення кешу картка зникає зі списку. */
  const likeBack = (item: LikeReceived) => {
    if (rate.isPending || ratingRef.current) return;
    ratingRef.current = true;
    rate
      .mutateAsync({ toUserId: item.userId, type: 'LIKE' })
      .then(
        (result) => result.matched && setMatch({ result, commonInterests: item.commonInterests }),
      )
      .catch(() => undefined)
      .finally(() => {
        ratingRef.current = false;
      });
  };

  return (
    <div className="likes-page">
      <div>
        <h1 className="feed-title">Вас вподобали</h1>
        {likes.isSuccess && total > 0 && (
          <p className="feed-subtitle">
            {total} {plural(total, 'людина виявила', 'людини виявили', 'людей виявили')}{' '}
            зацікавленість вашим профілем. Лайкніть у відповідь - і з&apos;явиться чат.
          </p>
        )}
      </div>

      {likes.isPending && <p className="muted">Завантаження…</p>}
      {likes.isError && <AlertError>{errorMessage(likes.error)}</AlertError>}

      {likes.isSuccess && total === 0 && (
        <div className="likes-empty">
          <span className="likes-empty-icon">
            <HeartOutlineIcon size={32} />
          </span>
          <h2>У вас поки немає отриманих лайків</h2>
          <p className="muted">
            Коли хтось вподобає вашу анкету, ця людина з&apos;явиться тут. А поки - перегляньте
            рекомендації.
          </p>
          <Link to="/feed" className="btn primary">
            До рекомендацій
          </Link>
        </div>
      )}

      {total > 0 && (
        <>
          {/* Перемикач-фільтр: aria-pressed показує диктору, яка кнопка ввімкнена */}
          <div className="likes-filters" role="group" aria-label="Які лайки показати">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              Усі · {total}
            </button>
            <button type="button" aria-pressed={filter === 'new'} onClick={() => setFilter('new')}>
              Нові · {newCount}
            </button>
          </div>

          {rate.isError && <AlertError>{errorMessage(rate.error)}</AlertError>}

          {shown.length === 0 ? (
            <p className="muted">Нових лайків за останні 3 доби немає.</p>
          ) : (
            <ul className="likes-grid">
              {shown.map((item) => (
                <li key={item.userId}>
                  <LikeCard item={item} busy={rate.isPending} onLikeBack={() => likeBack(item)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <MatchDialog match={match} onClose={() => setMatch(null)} />
    </div>
  );
}

function LikeCard({
  item,
  busy,
  onLikeBack,
}: {
  item: LikeReceived;
  busy: boolean;
  onLikeBack: () => void;
}) {
  const profileLink = `/users/${item.userId}`;
  // state.from — щоб з картки профілю повернутись саме сюди
  const state = { from: '/likes' };
  const place =
    item.distanceKm < 1 ? `${item.city} · у вашому місті` : `${item.city} · ${item.distanceKm} км`;

  return (
    <article className="like-card" aria-labelledby={`like-${item.userId}`}>
      {/* Фото — теж посилання на профіль; для диктора воно дублює ім'я, тому прибране з табуляції */}
      <Link to={profileLink} state={state} className="like-photo" tabIndex={-1} aria-hidden="true">
        {item.photoUrl ? <img src={item.photoUrl} alt="" /> : <span className="like-photo-empty" />}
        <span className="like-match">
          <SparklesIcon size={12} />
          {item.matchPercent}%
        </span>
        {item.isNew && <span className="like-new">Нове</span>}
      </Link>

      <div className="like-body">
        <h2 id={`like-${item.userId}`} className="like-name">
          <Link to={profileLink} state={state}>
            {item.name}, {item.age}
          </Link>
          {item.isNew && <span className="visually-hidden"> (новий лайк)</span>}
        </h2>
        <p className="like-place">{place}</p>
        {item.commonInterests.length > 0 && (
          <ul className="like-tags" aria-label="Спільні інтереси">
            {item.commonInterests.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        )}
        <button type="button" className="like-back" disabled={busy} onClick={onLikeBack}>
          <HeartIcon size={16} />
          Лайк у відповідь
        </button>
      </div>
    </article>
  );
}
