/**
 * 잠금화면·알림 센터에 남은 웹 푸시 알림을 앱 안의 읽음 상태에 맞춰 닫는다.
 * Android는 남아 있는 알림 수로 아이콘 점·숫자를 띄우므로, 앱에서 읽어도 이 알림이 남으면 뱃지가 사라지지 않는다.
 * 태그 모양은 backend/src/services/webPush.js(tagForNotification, 채팅 tag)와 같다.
 */

type TTrayNotification = { tag: string; close: () => void };

const CHAT_PREFIX = "chatMessage:";

async function trayNotifications(): Promise<TTrayNotification[]> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return [];
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.getNotifications) return [];
    return (await registration.getNotifications()) as TTrayNotification[];
  } catch {
    return [];
  }
}

async function closeWhere(match: (tag: string) => boolean): Promise<number> {
  let closed = 0;
  for (const notification of await trayNotifications()) {
    if (match(notification.tag || "")) {
      notification.close();
      closed += 1;
    }
  }
  return closed;
}

/** 채팅 알림 태그 끝의 방 id (`chatMessage:<room>` 또는 `chatMessage:board:<board>:<room>`) */
export function chatTagRoomId(tag: string): string | null {
  if (!tag.startsWith(CHAT_PREFIX)) return null;
  const parts = tag.slice(CHAT_PREFIX.length).split(":");
  return parts[parts.length - 1] || null;
}

/**
 * 다 읽은 방의 채팅 알림을 닫는다.
 * 목록에 없는 방(다른 학교 보드 등)은 읽었는지 모르므로 건드리지 않는다.
 */
export function closeReadChatTray(
  rooms: { _id: string; unreadCount?: number }[]
) {
  const read = new Set(
    rooms.filter((room) => !room.unreadCount).map((room) => room._id)
  );
  if (read.size === 0) return Promise.resolve(0);
  return closeWhere((tag) => {
    const roomId = chatTagRoomId(tag);
    return roomId !== null && read.has(roomId);
  });
}

type TTagSource = {
  _id?: string;
  notificationType?: string;
  relatedEntity?: { type?: string; id?: string } | null;
};

/** backend tagForNotification과 같은 규칙 */
export function notificationTag(notification: TTagSource): string {
  const type = notification.notificationType || "notification";
  const entity = notification.relatedEntity;
  if (entity?.type && entity?.id) return `${type}:${entity.type}:${entity.id}`;
  return `${type}:${notification._id || "unknown"}`;
}

/** 확인하지 않은 알림 목록에 없는 (채팅·시험 알림이 아닌) 푸시 알림을 닫는다. */
export function syncNotificationTray(unchecked: TTagSource[]) {
  const keep = new Set(unchecked.map(notificationTag));
  return closeWhere(
    (tag) =>
      !!tag &&
      !tag.startsWith(CHAT_PREFIX) &&
      !tag.startsWith("test:") &&
      tag !== "altsis-notification" &&
      !keep.has(tag)
  );
}
