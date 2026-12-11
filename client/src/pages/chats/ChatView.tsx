import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Link, useNavigate } from 'react-router';
import {
  SOCKET_EVENTS,
  type ChatMessage,
  type ChatPartner,
  type TypingEvent,
} from '@dating/shared';
import { ApiError } from '../../api/http';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AlertError } from '../../components/Field';
import { ChevronLeftIcon, MoreIcon } from '../../components/icons';
import { useMe } from '../../hooks/auth';
import { useChat, useDeleteChat, useMarkRead } from '../../hooks/chats';
import { socket } from '../../realtime/socket';
import { dayKey, dayLabel, timeOf } from '../../utils/chat-time';
import { formatDate } from '../../utils/date';
import { errorMessage } from '../../utils/form';
import { ComplaintDialog } from '../user/ComplaintDialog';
import { ChatAvatar } from './ChatAvatar';
import { MessageInput } from './MessageInput';

/** Крапки «друкує…» зникають, якщо 3 с не було нових подій 'typing'. */
const TYPING_HIDE_MS = 3000;
const BOTTOM_GAP = 60;

function usePageVisible() {
  return useSyncExternalStore(
    (onChange) => {
      document.addEventListener('visibilitychange', onChange);
      return () => document.removeEventListener('visibilitychange', onChange);
    },
    () => document.visibilityState === 'visible',
  );
}

/** Меню «⋯»: закривається кліком поза ним і клавішею Esc. */
function ChatMenu({
  onProfile,
  onDelete,
  onReport,
}: {
  onProfile: () => void;
  onDelete: () => void;
  onReport: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const item = (label: string, action: () => void, danger = false) => (
    <li role="none">
      <button
        type="button"
        role="menuitem"
        className={danger ? 'chat-menu-item danger' : 'chat-menu-item'}
        onClick={() => {
          setOpen(false);
          action();
        }}
      >
        {label}
      </button>
    </li>
  );

  return (
    <div className="chat-menu-wrap" ref={ref}>
      <button
        type="button"
        className="chat-icon-btn"
        aria-label="Дії з чатом"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreIcon size={20} />
      </button>
      {open && (
        <ul className="chat-menu" role="menu">
          {item('Переглянути профіль', onProfile)}
          {item('Видалити чат', onDelete, true)}
          {item('Поскаржитися', onReport, true)}
        </ul>
      )}
    </div>
  );
}

function Bubble({ message, mine }: { message: ChatMessage; mine: boolean }) {
  return (
    <div className={mine ? 'msg mine' : 'msg theirs'}>
      <p className="msg-text">{message.text}</p>
      <span className="msg-meta">
        <time dateTime={message.createdAt}>{timeOf(message.createdAt)}</time>
        {mine && (
          <span className={message.readAt ? 'msg-status read' : 'msg-status'}>
            <span aria-hidden="true">{message.readAt ? '✓✓' : '✓'}</span>
            <span className="visually-hidden">{message.readAt ? 'Прочитано' : 'Надіслано'}</span>
          </span>
        )}
      </span>
    </div>
  );
}

function ChatHeader({
  partner,
  matchedAt,
  onDelete,
  onReport,
}: {
  partner: ChatPartner;
  matchedAt: string;
  onDelete: () => void;
  onReport: () => void;
}) {
  const navigate = useNavigate();
  const profile = `/users/${partner.userId}`;
  return (
    <header className="chat-head">
      <Link to="/chats" className="chat-icon-btn chat-back" aria-label="До списку чатів">
        <ChevronLeftIcon size={22} />
      </Link>
      <ChatAvatar partner={partner} size={44} showOnline />
      <div className="chat-head-text">
        <h2 className="chat-head-name">
          {partner.name}, {partner.age}
        </h2>
        <p className="chat-head-sub">
          {partner.online && <span className="chat-online">онлайн · </span>}
          метч від {formatDate(matchedAt)}
        </p>
      </div>
      <Link to={profile} className="btn chat-profile-btn">
        Профіль
      </Link>
      <ChatMenu onProfile={() => navigate(profile)} onDelete={onDelete} onReport={onReport} />
    </header>
  );
}

/**
 * Відкритий чат (макет 11, UC-10): шапка, історія з роздільниками днів, «друкує…», поле.
 * Повідомлення приходять двома шляхами — відповіддю на POST і подією сокета, — обидва
 * дописують їх у кеш TanStack Query (hooks/chats.ts), а цей компонент лише показує кеш.
 */
export function ChatView({ matchId }: { matchId: string }) {
  const chat = useChat(matchId);
  const myId = useMe().data?.id;
  const markRead = useMarkRead(matchId);
  const del = useDeleteChat();
  const navigate = useNavigate();
  const visible = usePageVisible();
  const [dialog, setDialog] = useState<'delete' | 'report' | null>(null);
  const [typing, setTyping] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const prependRef = useRef<{ height: number; top: number } | null>(null);
  const readAttemptRef = useRef<string | null>(null);

  const details = chat.data?.pages[0];
  const partnerId = details?.partner.userId;
  // Сторінки: 0 — найновіші; показуємо від старих до нових
  const messages = useMemo(
    () => (chat.data ? [...chat.data.pages].reverse().flatMap((p) => p.messages) : []),
    [chat.data],
  );
  const last = messages.at(-1);

  // «Друкує…»: подія від співрозмовника; нове повідомлення від нього прибирає крапки одразу
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onTyping = ({ matchId: id }: TypingEvent) => {
      if (id !== matchId) return;
      setTyping(true);
      clearTimeout(timer);
      timer = setTimeout(() => setTyping(false), TYPING_HIDE_MS);
    };
    const onMessage = (m: ChatMessage) => {
      if (m.matchId === matchId && m.senderId !== myId) {
        clearTimeout(timer);
        setTyping(false);
      }
    };
    socket.on(SOCKET_EVENTS.TYPING, onTyping);
    socket.on(SOCKET_EVENTS.MESSAGE_NEW, onMessage);
    return () => {
      clearTimeout(timer);
      socket.off(SOCKET_EVENTS.TYPING, onTyping);
      socket.off(SOCKET_EVENTS.MESSAGE_NEW, onMessage);
    };
  }, [matchId, myId]);

  // Прочитання: є непрочитане вхідне і вкладку видно. readAttemptRef — щоб не надсилати
  // той самий запит двічі (і не зациклитись, якщо сервер відповів помилкою)
  const lastUnread = [...messages].reverse().find((m) => m.senderId === partnerId && !m.readAt);
  useEffect(() => {
    if (!lastUnread || !visible || readAttemptRef.current === lastUnread.id) return;
    readAttemptRef.current = lastUnread.id;
    markRead.mutate();
  }, [lastUnread, visible, markRead]);

  // Догрузили старші: зберігаємо місце, на якому людина читала (вміст виріс згори)
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || !prependRef.current) return;
    const { height, top } = prependRef.current;
    el.scrollTop = top + (el.scrollHeight - height);
    prependRef.current = null;
  }, [messages]);

  // Відкриття чату і нове повідомлення: донизу, якщо людина вже була внизу або це її власне
  const lastId = last?.id;
  const lastMine = last?.senderId === myId;
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && lastId && (atBottomRef.current || lastMine)) el.scrollTop = el.scrollHeight;
  }, [lastId, lastMine]);
  // Крапки «друкує…» з'явились унизу — теж прокручуємо, щоб їх було видно
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && typing && atBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [typing]);

  const handleScroll = () => {
    const el = listRef.current;
    if (el) atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_GAP;
  };

  const loadOlder = () => {
    const el = listRef.current;
    if (el) prependRef.current = { height: el.scrollHeight, top: el.scrollTop };
    void chat.fetchNextPage();
  };

  // 404: чат видалили (тут чи в іншого), співрозмовника заблокували або видалили акаунт.
  // Поки триває наше власне видалення, цей стан не показуємо — далі буде перехід на /chats
  const gone =
    chat.error instanceof ApiError && chat.error.status === 404 && !del.isPending && !del.isSuccess;
  if (gone) {
    return (
      <div className="chat-empty">
        <h2>Чат більше недоступний</h2>
        <p className="muted">
          Можливо, його видалили або акаунт співрозмовника більше не активний.
        </p>
        <Link to="/chats" className="btn">
          До списку чатів
        </Link>
      </div>
    );
  }
  if (chat.isError && !details) return <AlertError>{errorMessage(chat.error)}</AlertError>;
  if (!details) return <p className="muted chat-loading">Завантаження…</p>;

  const { partner } = details;

  return (
    <div className="chat">
      <ChatHeader
        partner={partner}
        matchedAt={details.matchedAt}
        onDelete={() => setDialog('delete')}
        onReport={() => setDialog('report')}
      />

      <div
        className="chat-messages"
        ref={listRef}
        onScroll={handleScroll}
        role="log"
        aria-label={`Листування: ${partner.name}`}
      >
        {chat.hasNextPage && (
          <button
            type="button"
            className="chat-older"
            onClick={loadOlder}
            disabled={chat.isFetchingNextPage}
          >
            {chat.isFetchingNextPage ? 'Завантаження…' : 'Завантажити попередні'}
          </button>
        )}
        {messages.length === 0 && (
          <p className="chat-start muted">
            Ви вподобали одне одного - напишіть перше повідомлення!
          </p>
        )}
        {messages.map((m, i) => (
          <Fragment key={m.id}>
            {(i === 0 || dayKey(messages[i - 1].createdAt) !== dayKey(m.createdAt)) && (
              <div className="chat-day">
                <span>{dayLabel(m.createdAt)}</span>
              </div>
            )}
            <Bubble message={m} mine={m.senderId === myId} />
          </Fragment>
        ))}
        {typing && (
          <div className="msg theirs typing">
            <span className="typing-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className="visually-hidden">{partner.name} друкує…</span>
          </div>
        )}
      </div>

      <MessageInput matchId={matchId} />

      {dialog === 'delete' && (
        <ConfirmDialog
          title="Видалити чат?"
          confirmText="Видалити"
          pendingText="Видалення…"
          pending={del.isPending}
          error={del.isError && <AlertError>{errorMessage(del.error)}</AlertError>}
          onConfirm={() =>
            del.mutate(matchId, { onSuccess: () => navigate('/chats', { replace: true }) })
          }
          onClose={() => setDialog(null)}
        >
          Листування з цією людиною зникне в обох, а ви більше не зможете писати одне одному.
        </ConfirmDialog>
      )}
      {dialog === 'report' && (
        <ComplaintDialog
          target={{ userId: partner.userId, name: partner.name, age: partner.age }}
          onCancel={() => setDialog(null)}
          onDone={() => setDialog(null)}
        />
      )}
    </div>
  );
}
