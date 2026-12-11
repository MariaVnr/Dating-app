import type { ChatPartner } from '@dating/shared';

/**
 * Аватар співрозмовника: фото або перша літера імені на градієнті.
 * online — зелена крапка (лише візуально: текст «онлайн» є поруч для диктора).
 */
export function ChatAvatar({
  partner,
  size,
  showOnline = false,
}: {
  partner: ChatPartner;
  size: number;
  showOnline?: boolean;
}) {
  return (
    <span className="chat-avatar" style={{ width: size, height: size }} aria-hidden="true">
      {partner.photoUrl ? (
        <img src={partner.photoUrl} alt="" />
      ) : (
        <span className="chat-avatar-initial" style={{ fontSize: Math.round(size * 0.4) }}>
          {partner.name.charAt(0).toUpperCase()}
        </span>
      )}
      {showOnline && partner.online && <span className="chat-online-dot" />}
    </span>
  );
}
