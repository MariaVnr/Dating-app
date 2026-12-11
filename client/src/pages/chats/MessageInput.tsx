import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { MESSAGE_MAX, SOCKET_EVENTS } from '@dating/shared';
import { AlertError } from '../../components/Field';
import { SendIcon } from '../../components/icons';
import { useSendMessage } from '../../hooks/chats';
import { socket } from '../../realtime/socket';
import { errorMessage } from '../../utils/form';

/** Не частіше ніж раз на 2 с повідомляємо співрозмовника, що людина друкує. */
const TYPING_EVERY_MS = 2000;

/**
 * Поле введення (UC-10): Enter — надіслати, Shift+Enter — новий рядок.
 * Порожнє (після trim) не надсилається; помилка показується під полем, а текст лишається.
 */
export function MessageInput({ matchId }: { matchId: string }) {
  const [text, setText] = useState('');
  const send = useSendMessage(matchId);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  // Запобіжник подвійного надсилання: стан React оновиться лише після перемальовування,
  // а ref — одразу, тож другий Enter, натиснутий тієї ж миті, нічого не надішле
  const sendingRef = useRef(false);
  const lastTypingRef = useRef(0);

  const trimmed = text.trim();

  const resize = () => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight + 2}px`;
  };

  const handleChange = (value: string) => {
    setText(value);
    send.reset(); // нова спроба — стара помилка вже не актуальна
    const now = Date.now();
    if (value.trim() && now - lastTypingRef.current > TYPING_EVERY_MS) {
      lastTypingRef.current = now;
      socket.emit(SOCKET_EVENTS.TYPING, { matchId });
    }
  };

  const submit = () => {
    if (!trimmed || sendingRef.current) return;
    sendingRef.current = true;
    send.mutate(trimmed, {
      onSuccess: () => {
        setText('');
        requestAnimationFrame(resize); // після очищення поле знову в один рядок
        fieldRef.current?.focus();
      },
      onSettled: () => {
        sendingRef.current = false;
      },
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // isComposing: Enter, яким підтверджують введення (IME), повідомлення не надсилає
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form className="chat-input" onSubmit={handleSubmit}>
      <div className="chat-input-row">
        <textarea
          ref={fieldRef}
          className="chat-input-field"
          rows={1}
          value={text}
          maxLength={MESSAGE_MAX}
          placeholder="Напишіть повідомлення…"
          aria-label="Повідомлення"
          onChange={(e) => {
            handleChange(e.target.value);
            resize();
          }}
          onKeyDown={handleKeyDown}
          autoFocus
        />
        <button
          type="submit"
          className="chat-send"
          aria-label="Надіслати"
          disabled={!trimmed || send.isPending}
        >
          <SendIcon size={20} />
        </button>
      </div>
      {send.isError && <AlertError>{errorMessage(send.error)}</AlertError>}
    </form>
  );
}
