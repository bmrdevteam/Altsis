/**
 * 상단바 메시지 창의 1:1 상태를 다른 화면(보드 채팅의 멤버 목록)이 읽는 곳.
 * 1:1 방 목록은 상단바(Chat.tsx) 한 곳에서만 부르고, 여기로 알린 값을 나눠 본다.
 */
import { useSyncExternalStore } from "react";
import { TChatRoom } from "types/chat";

export type TDirectChats = {
  /** 상대(user ObjectId)마다 안 읽은 수 */
  unread: Record<string, number>;
  /** 지금 메시지 창에 열려 있는 1:1의 상대 */
  openUser: string | null;
};

const EMPTY: TDirectChats = { unread: {}, openUser: null };

let state = EMPTY;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => state;

export function publishDirectChats(next: TDirectChats = EMPTY) {
  state = next;
  listeners.forEach((listener) => listener());
}

export const useDirectChats = () => useSyncExternalStore(subscribe, read);

/** 1:1 방의 상대. 1:1이 아니면 undefined */
export const directPartnerOf = (room: TChatRoom | null | undefined, myId?: string) =>
  room?.type === "direct" ? room.participants.find((p) => p.user !== myId) : undefined;

/** 상대마다 안 읽은 수(안 읽은 것이 있는 사람만) */
export function directUnreadByUser(rooms: TChatRoom[], myId?: string): Record<string, number> {
  const unread: Record<string, number> = {};
  rooms.forEach((room) => {
    const partner = directPartnerOf(room, myId);
    if (!partner || !room.unreadCount) return;
    unread[partner.user] = (unread[partner.user] || 0) + room.unreadCount;
  });
  return unread;
}
