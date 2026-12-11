import { useState } from 'react';
import { Link } from 'react-router';
import type { DatingGoal, RecommendationCard } from '@dating/shared';
import { HeartOutlineIcon, MapPinIcon, SparklesIcon } from '../../components/icons';

/** Ціль кандидата у вигляді фрази на картці. */
const GOAL_PHRASES: Record<DatingGoal, string> = {
  SERIOUS_RELATIONSHIP: 'Шукає серйозні стосунки',
  CASUAL_DATING: 'Шукає побачення без зобовʼязань',
  FRIENDSHIP: 'Шукає дружбу',
  COMMUNICATION: 'Хоче просто поспілкуватися',
};

/** «Київ · 3 км від вас»; координати беруться за містом, тож з одного міста відстань 0. */
function locationText(card: RecommendationCard): string {
  return card.distanceKm < 1
    ? `${card.city} · у вашому місті`
    : `${card.city} · ${card.distanceKm} км від вас`;
}

/**
 * Картка анкети у стрічці (макети 06, M-06): фото на всю картку, дані — поверх нього внизу.
 * Між фото перемикаються натисканням на ліву / праву половину (як у сторіз).
 * Сторінка задає key={card.userId}, тож для нової анкети стан (номер фото) починається з нуля.
 */
export function ProfileCard({ card }: { card: RecommendationCard }) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const photos = card.photos;
  const photo = photos[photoIndex];

  // Спільні інтереси — першими
  const interests = [...card.interests].sort((a, b) => Number(b.common) - Number(a.common));

  return (
    <article className="rec-card" aria-label={`Анкета: ${card.name}, ${card.age}`}>
      {photo ? (
        <img
          className="rec-photo"
          src={photo.url}
          alt={`Фото ${photoIndex + 1} з ${photos.length}`}
        />
      ) : (
        // Без фото — силует, як у макеті
        <div className="rec-photo rec-photo-empty" aria-hidden="true">
          <span className="rec-silhouette-head" />
          <span className="rec-silhouette-body" />
        </div>
      )}

      {photos.length > 1 && (
        <>
          <div className="rec-indicators" aria-hidden="true">
            {photos.map((p, i) => (
              <span key={p.id} className={i === photoIndex ? 'active' : undefined} />
            ))}
          </div>
          <button
            type="button"
            className="rec-photo-nav prev"
            aria-label="Попереднє фото"
            disabled={photoIndex === 0}
            onClick={() => setPhotoIndex(photoIndex - 1)}
          />
          <button
            type="button"
            className="rec-photo-nav next"
            aria-label="Наступне фото"
            disabled={photoIndex === photos.length - 1}
            onClick={() => setPhotoIndex(photoIndex + 1)}
          />
        </>
      )}

      <span className="rec-match">
        <SparklesIcon size={14} />
        {card.matchPercent}% збіг
      </span>

      <div className="rec-info">
        <div className="rec-name-row">
          <h2 className="rec-name">
            {card.name}, {card.age}
          </h2>
          {}
          <Link
            to={`/users/${card.userId}`}
            state={{ from: '/feed' }}
            className="rec-more"
            aria-label={`Детальніше про ${card.name}`}
          >
            Детальніше
          </Link>
        </div>
        <p className="rec-meta">
          <span>
            <MapPinIcon size={18} />
            {locationText(card)}
          </span>
          <span>
            <HeartOutlineIcon size={18} />
            {GOAL_PHRASES[card.goal]}
          </span>
        </p>
        {card.bio && <p className="rec-bio">{card.bio}</p>}
        <ul className="rec-tags" aria-label="Інтереси">
          {interests.map((i) => (
            <li key={i.id} className={i.common ? 'common' : undefined}>
              {i.name}
              {i.common && <span className="visually-hidden"> (спільний)</span>}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
