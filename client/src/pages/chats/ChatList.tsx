import { useState } from 'react';
import { Link } from 'react-router';
import type { ChatList as ChatListData, ChatListItem } from '@dating/shared';
import { SearchIcon } from '../../components/icons';
import { useMe } from '../../hooks/auth';
import { listTime } from '../../utils/chat-time';
import { ChatAvatar } from './ChatAvatar';

/** Рядок у «Повідомленнях»: аватар, ім'я, час, останнє повідомлення, непрочитані. */
function ChatRow({ chat, active, myId }: { chat: ChatListItem; active: boolean; myId?: string }) {
  const last = chat.lastMessage!;
  return (
    <li>
      <Link
        to={`/chats/${chat.matchId}`}
        className={active ? 'chat-row active' : 'chat-row'}
        aria-current={active ? 'page' : undefined}
      >
        <ChatAvatar partner={chat.partner} size={52} showOnline />
        <span className="chat-row-body">
          <span className="chat-row-top">
            <span className="chat-row-name">
              {chat.partner.name}
              {chat.partner.online && <span className="visually-hidden">, онлайн</span>}
            </span>
            <time className="chat-row-time" dateTime={last.createdAt}>
              {listTime(last.createdAt)}
            </time>
          </span>
          <span className="chat-row-bottom">
            <span className="chat-row-text">
              {last.senderId === myId && 'Ти: '}
              {last.text}
            </span>
            {chat.unread > 0 && (
              <span className="chat-unread">
                <span className="visually-hidden">Непрочитаних: </span>
                {chat.unread}
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

/**
 * Ліва колонка сторінки чатів (макет 10): пошук, «Нові метчі» (пари без повідомлень)
 * і «Повідомлення». Пошук — на клієнті: усі чати вже завантажено одним запитом.
 */
export function ChatList({ data, activeId }: { data: ChatListData; activeId?: string }) {
  const [query, setQuery] = useState('');
  const myId = useMe().data?.id;

  const q = query.trim().toLowerCase();
  const byName = (c: ChatListItem) => c.partner.name.toLowerCase().includes(q);
  const newMatches = data.newMatches.filter(byName);
  const chats = data.chats.filter(byName);

  return (
    <aside className="chat-list" aria-label="Список чатів">
      <h1 className="chat-list-title">Чати</h1>
      <label className="chat-search">
        <SearchIcon size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пошук за ім'ям"
          aria-label="Пошук чату за ім'ям"
        />
      </label>

      {newMatches.length > 0 && (
        <section className="chat-section" aria-labelledby="new-matches-title">
          <h2 id="new-matches-title" className="chat-section-title">
            Нові метчі · {newMatches.length}
          </h2>
          <ul className="new-matches">
            {newMatches.map((m) => (
              <li key={m.matchId}>
                <Link
                  to={`/chats/${m.matchId}`}
                  className={m.matchId === activeId ? 'new-match active' : 'new-match'}
                  aria-current={m.matchId === activeId ? 'page' : undefined}
                >
                  <span className="new-match-ring">
                    <ChatAvatar partner={m.partner} size={64} />
                  </span>
                  <span className="new-match-name">{m.partner.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="chat-section" aria-labelledby="messages-title">
        <h2 id="messages-title" className="chat-section-title">
          Повідомлення
        </h2>
        {chats.length > 0 ? (
          <ul className="chat-rows">
            {chats.map((c) => (
              <ChatRow key={c.matchId} chat={c} active={c.matchId === activeId} myId={myId} />
            ))}
          </ul>
        ) : (
          <p className="chat-list-empty">
            {q ? 'Нікого не знайдено' : 'Листування ще немає - напишіть комусь із нових метчів'}
          </p>
        )}
      </section>
    </aside>
  );
}
