/**
 * 보드 채팅 워크스페이스 기능 도우미: @멘션 입력, 안 읽은 첫 메시지, 알림 끈 방 뱃지.
 * 멘션 규칙은 backend/src/services/boardChatWorkspace.js(mentionsName)와 같다.
 */
import { TChatMessage, TChatRoom } from "types/chat";

/** 입력 끝에서 쓰는 중인 "@검색어" (없으면 null). "@"만 쳤으면 "" */
export function activeMentionQuery(text: string): string | null {
  const match = /(?:^|\s)@([^\s@]{0,20})$/.exec(text);
  return match ? match[1] : null;
}

/** 입력 끝의 "@검색어"를 "@이름 "으로 바꾼다 */
export function insertMention(text: string, name: string): string {
  return text.replace(/@([^\s@]{0,20})$/, `@${name} `);
}

const MENTION_END = /[\s.,!?)\]}:;~]/;
const HONORIFIC = "님";

/** 본문이 그 이름을 멘션하는지 ("@이름" 다음이 끝·공백·문장부호·호칭) */
export function mentionsName(content: string | undefined, name?: string) {
  if (!content || !name) return false;
  const token = `@${name}`;
  for (let i = content.indexOf(token); i !== -1; i = content.indexOf(token, i + 1)) {
    const rest = content.slice(i + token.length);
    if (!rest || MENTION_END.test(rest[0]) || rest.startsWith(HONORIFIC)) return true;
  }
  return false;
}

/**
 * text의 at 자리(@ 다음)에서 시작하는 멤버 이름. mentionsName과 같은 끝 규칙을 쓰고, 긴 이름부터 맞춘다.
 * 본문의 @이름을 칩으로 칠할 때 쓴다.
 */
export function mentionNameAt(text: string, at: number, names: string[]) {
  return [...names]
    .sort((a, b) => b.length - a.length)
    .find((n) => {
      if (!n || !text.startsWith(n, at)) return false;
      const rest = text.slice(at + n.length);
      return !rest || MENTION_END.test(rest[0]) || rest.startsWith(HONORIFIC);
    });
}

/** 이 방을 열기 전 마지막으로 읽은 때 뒤에 다른 사람이 보낸 첫 메시지 */
export function firstUnreadMessageId(
  messages: TChatMessage[],
  myObjectId: string | undefined,
  lastReadAt: string | Date | undefined | null
): string | null {
  if (!myObjectId || !lastReadAt) return null;
  const since = new Date(lastReadAt).getTime();
  if (Number.isNaN(since)) return null;
  const first = messages.find(
    (m) =>
      m.sender !== myObjectId &&
      m.messageType !== "system" &&
      new Date(m.createdAt).getTime() > since
  );
  return first ? first._id : null;
}

/** 메시지 묶음 DOM id (찾기 결과·안 읽음 위치로 이동할 때 씀) */
export const boardChatMessageDomId = (messageId: string) =>
  `board-chat-msg-${messageId}`;

/** 상단바·보드 탭 뱃지에 셀 안 읽은 수. 알림을 끈 방은 세지 않는다 (방 목록에는 흐리게 보인다) */
export function roomBadgeCount(room: Pick<TChatRoom, "unreadCount" | "isMuted">) {
  return room.isMuted ? 0 : room.unreadCount ?? 0;
}

/** 보드 채팅방들의 뱃지 합 (알림 끈 방 제외) */
export function boardBadgeTotal(rooms: Pick<TChatRoom, "unreadCount" | "isMuted">[]) {
  return rooms.reduce((sum, room) => sum + roomBadgeCount(room), 0);
}

/** 새 메시지 소켓 알림이 알림을 끈 방에서 온 것이고 나를 멘션하지도 않았는지 (소리·뱃지 건너뜀) */
export function isQuietNewMessage(
  data: { muted?: boolean; message?: Pick<TChatMessage, "content"> },
  myName?: string
) {
  return !!data.muted && !mentionsName(data.message?.content, myName);
}
