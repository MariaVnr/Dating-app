import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { plural, type InteractionResult, type RecommendationCard } from '@dating/shared';
import { HeartIcon, MessageIcon } from '../../components/icons';
import { useMe } from '../../hooks/auth';
import { useMyPhotos } from '../../hooks/profile';

/** Пара, що щойно утворилась: відповідь сервера + картка, яку лайкнули (для спільних інтересів). */
export interface NewMatch {
  result: InteractionResult;
  card: RecommendationCard;
}

/** Кружок з фото або першою літерою імені, якщо фото немає. */
function Avatar({
  url,
  name,
  variant,
}: {
  url?: string | null;
  name: string;
  variant: 'me' | 'them';
}) {
  return (
    <span className={`match-avatar ${variant}`}>
      {url ? <img src={url} alt="" /> : name.charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * «Це метч!» (макет 06b).
 */
export function MatchDialog({ match, onClose }: { match: NewMatch | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const me = useMe();
  const myPhotos = useMyPhotos();
  const navigate = useNavigate();

  useEffect(() => {
    const dialog = ref.current;
    if (match && !dialog?.open) dialog?.showModal();
    if (!match && dialog?.open) dialog.close();
  }, [match]);

  const close = () => ref.current?.close(); // далі спрацює onClose

  const partner = match?.result.user;
  const common = match?.card.interests.filter((i) => i.common) ?? [];

  return (
    <dialog
      ref={ref}
      className="dialog match-dialog"
      aria-labelledby="match-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      {partner && (
        <div className="match-body">
          <h2 id="match-title" className="match-title">
            Це метч!
          </h2>
          <p className="match-subtitle">Ви та {partner.name} вподобали одне одного</p>

          <div className="match-avatars">
            <Avatar url={myPhotos.data?.[0]?.url} name={me.data?.name ?? 'Я'} variant="me" />
            <Avatar url={partner.photoUrl} name={partner.name} variant="them" />
            <span className="match-heart" aria-hidden="true">
              <HeartIcon size={26} />
            </span>
          </div>

          {common.length > 0 && (
            <p className="match-common">
              {common.length}{' '}
              {plural(common.length, 'спільний інтерес', 'спільні інтереси', 'спільних інтересів')}:{' '}
              {common.map((i) => i.name).join(', ')}
            </p>
          )}

          <div className="match-actions">
            {}
            <button type="button" className="match-write" onClick={() => navigate('/chats')}>
              <MessageIcon />
              Написати повідомлення
            </button>
            <button type="button" className="match-continue" onClick={close}>
              Продовжити перегляд
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
