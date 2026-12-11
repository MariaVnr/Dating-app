import { Link, useParams } from 'react-router';
import { AlertError } from '../../components/Field';
import { MessageIcon } from '../../components/icons';
import { useChats } from '../../hooks/chats';
import { errorMessage } from '../../utils/form';
import { ChatList } from './ChatList';
import { ChatView } from './ChatView';

/**
 * /chats і /chats/:matchId — одна сторінка (макети 10, 11): зліва список, справа чат.
 * На телефоні видно щось одне: без matchId — список, з ним — чат (CSS за класом has-open).
 */
export function ChatsPage() {
  const { matchId } = useParams();
  const chats = useChats();

  if (chats.isPending) return <p className="muted">Завантаження…</p>;
  if (chats.isError) return <AlertError>{errorMessage(chats.error)}</AlertError>;

  const { newMatches, chats: withMessages } = chats.data;
  // UC-09, розширення: пар ще немає зовсім (чат за прямим посиланням усе одно відкриваємо)
  if (!matchId && newMatches.length === 0 && withMessages.length === 0) {
    return (
      <div className="chats-none">
        <span className="chats-none-icon" aria-hidden="true">
          <MessageIcon size={32} />
        </span>
        <h1>У вас поки немає метчів</h1>
        <p className="muted">Коли ви з кимось вподобаєте одне одного, тут з'явиться чат.</p>
        <Link to="/feed" className="btn primary">
          До рекомендацій
        </Link>
      </div>
    );
  }

  return (
    <div className={matchId ? 'chats has-open' : 'chats'}>
      <ChatList data={chats.data} activeId={matchId} />
      <section className="chat-pane">
        {matchId ? (
          // key: інший чат — новий компонент з порожнім полем введення й прокруткою
          <ChatView key={matchId} matchId={matchId} />
        ) : (
          <div className="chat-empty">
            <span className="chats-none-icon" aria-hidden="true">
              <MessageIcon size={32} />
            </span>
            <h2>Оберіть чат</h2>
            <p className="muted">
              Почніть розмову з одним із нових метчів - перше повідомлення завжди найважче.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
