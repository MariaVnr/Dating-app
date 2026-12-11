import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  DATING_GOAL_LABELS,
  plural,
  type InteractionType,
  type ProfileDetails,
} from '@dating/shared';
import { AlertError } from '../../components/Field';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  FlagIcon,
  HeartIcon,
  HeartOutlineIcon,
  MapPinIcon,
  MessageIcon,
  SparklesIcon,
  XIcon,
} from '../../components/icons';
import { useProfileDetails, useRateProfile } from '../../hooks/recommendations';
import { errorMessage } from '../../utils/form';
import { commonNames, MatchDialog, type NewMatch } from '../feed/MatchDialog';
import { ComplaintDialog } from './ComplaintDialog';

/** Звідки можна прийти на картку; туди ж повертаємось після оцінки чи скарги. */
const BACK_LINKS = {
  '/feed': 'До рекомендацій',
  '/likes': 'До лайків',
} as const;
type BackPath = keyof typeof BACK_LINKS;

/** state.from передає сторінка, з якої перейшли; без нього (пряме посилання) — стрічка. */
function backPathFrom(state: unknown): BackPath {
  const from = (state as { from?: unknown } | null)?.from;
  return from === '/likes' ? '/likes' : '/feed';
}

/** UC-06: картка профілю іншого користувача (макети 07, 07b). */
export function UserProfilePage() {
  const { userId = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const back = backPathFrom(location.state);
  const details = useProfileDetails(userId);

  return (
    <div className="user-page">
      <Link to={back} className="user-back">
        {`<- ${BACK_LINKS[back]}`}
      </Link>
      {details.isPending && <p className="muted">Завантаження анкети…</p>}
      {details.isError && <AlertError>{errorMessage(details.error)}</AlertError>}
      {details.data && (
        <UserProfile key={userId} profile={details.data} onLeave={() => navigate(back)} />
      )}
    </div>
  );
}

function UserProfile({ profile, onLeave }: { profile: ProfileDetails; onLeave: () => void }) {
  const navigate = useNavigate();
  const rate = useRateProfile();
  const [match, setMatch] = useState<NewMatch | null>(null);
  const [complaintOpen, setComplaintOpen] = useState(false);
  const ratingRef = useRef(false);

  const handleRate = (type: InteractionType) => {
    if (rate.isPending || ratingRef.current) return;
    ratingRef.current = true;
    rate
      .mutateAsync({ toUserId: profile.userId, type })
      .then((result) => {
        if (result.matched) setMatch({ result, commonInterests: commonNames(profile) });
        else onLeave();
      })
      .catch(() => undefined)
      .finally(() => {
        ratingRef.current = false;
      });
  };

  const common = profile.interests.filter((i) => i.common).length;
  // Спільні інтереси — першими
  const interests = [...profile.interests].sort((a, b) => Number(b.common) - Number(a.common));
  const location =
    profile.distanceKm < 1
      ? `${profile.city} · у вашому місті`
      : `${profile.city} · ${profile.distanceKm} км від вас`;

  return (
    <div className="user-layout">
      <Gallery profile={profile} />

      <section className="user-panel" aria-labelledby="user-name">
        <div className="user-head">
          <h1 id="user-name" className="user-name">
            {profile.name}, {profile.age}
          </h1>
          <span className="user-match">
            <SparklesIcon size={14} />
            {profile.matchPercent}% збіг
          </span>
        </div>
        <p className="user-meta">
          <span>
            <MapPinIcon size={18} />
            {location}
          </span>
          {profile.activeRecently && (
            <span>
              <ClockIcon size={18} />
              Нещодавно онлайн
            </span>
          )}
        </p>

        <div className="user-section">
          <h2 className="user-label">Мета знайомства</h2>
          <span className="user-goal">
            <HeartOutlineIcon size={16} />
            {DATING_GOAL_LABELS[profile.goal]}
          </span>
        </div>

        {profile.bio && (
          <div className="user-section">
            <h2 className="user-label">Про себе</h2>
            <p className="user-bio">{profile.bio}</p>
          </div>
        )}

        <div className="user-section">
          <h2 className="user-label">
            Інтереси
            {common > 0 && ` · ${common} ${plural(common, 'спільний', 'спільні', 'спільних')}`}
          </h2>
          <ul className="user-tags">
            {interests.map((i) => (
              <li key={i.id} className={i.common ? 'common' : undefined}>
                {i.name}
                {i.common && <span className="visually-hidden"> (спільний)</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="user-footer">
          {profile.matchId || profile.myRating ? (
            <div className="user-status">
              <p>{profile.matchId ? 'У вас взаємна симпатія' : 'Ви вже оцінили цю анкету'}</p>
              {profile.matchId && (
                <button type="button" className="btn primary" onClick={() => navigate('/chats')}>
                  <MessageIcon />
                  Написати
                </button>
              )}
            </div>
          ) : (
            <>
              {profile.likedMe && (
                <p className="user-liked-me">
                  <HeartIcon size={16} />
                  Ця людина вже вподобала вас - лайкніть у відповідь
                </p>
              )}
              <div className="user-actions">
                <button
                  type="button"
                  className="btn user-skip"
                  disabled={rate.isPending}
                  onClick={() => handleRate('SKIP')}
                >
                  <XIcon />
                  Пропустити
                </button>
                <button
                  type="button"
                  className="btn primary user-like"
                  disabled={rate.isPending}
                  onClick={() => handleRate('LIKE')}
                >
                  <HeartIcon />
                  Лайк
                </button>
              </div>
            </>
          )}
          {rate.isError && <AlertError>{errorMessage(rate.error)}</AlertError>}

          <button
            type="button"
            className="link-btn user-report"
            onClick={() => setComplaintOpen(true)}
          >
            <FlagIcon size={16} />
            Поскаржитися
          </button>
        </div>
      </section>

      {complaintOpen && (
        <ComplaintDialog
          target={profile}
          onCancel={() => setComplaintOpen(false)}
          onDone={onLeave}
        />
      )}
      <MatchDialog match={match} onClose={onLeave} />
    </div>
  );
}

function Gallery({ profile }: { profile: ProfileDetails }) {
  const [index, setIndex] = useState(0);
  const photos = profile.photos;
  const photo = photos[index];

  return (
    <div className="user-gallery">
      <div className="user-photo">
        {photo ? (
          <img src={photo.url} alt={`Фото ${index + 1} з ${photos.length}: ${profile.name}`} />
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
