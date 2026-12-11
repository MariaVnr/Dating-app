import { useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

export function PhotoGallery({
  photos,
  name,
}: {
  photos: { id: string; url: string }[];
  name: string;
}) {
  const [index, setIndex] = useState(0);

  const photo = photos[index];

  return (
    <div className="user-gallery">
      <div className="user-photo">
        {photo ? (
          <img src={photo.url} alt={`Фото ${index + 1} з ${photos.length}: ${name}`} />
        ) : (
          <div className="rec-photo-empty user-photo-empty" aria-hidden="true">
            <span className="rec-silhouette-head" />
            <span className="rec-silhouette-body" />
          </div>
        )}
        {photos.length > 1 && (
          <>
            <span className="user-counter" aria-hidden="true">
              {index + 1} / {photos.length}
            </span>
            <button
              type="button"
              className="user-arrow prev"
              aria-label="Попереднє фото"
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
            >
              <ChevronLeftIcon size={22} />
            </button>
            <button
              type="button"
              className="user-arrow next"
              aria-label="Наступне фото"
              disabled={index === photos.length - 1}
              onClick={() => setIndex(index + 1)}
            >
              <ChevronRightIcon size={22} />
            </button>
          </>
        )}
      </div>

      {photos.length > 1 && (
        <ul className="user-thumbs">
          {photos.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                className={i === index ? 'active' : undefined}
                aria-label={`Показати фото ${i + 1}`}
                aria-current={i === index}
                onClick={() => setIndex(i)}
              >
                <img src={p.url} alt="" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
