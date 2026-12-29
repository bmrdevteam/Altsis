/**
 * 보드 채팅 푸시 제목을 받는 사람의 언어로 만든다(services/boardChatWorkspace.js·boardChatThreads.js가 쓴다).
 * 보드·방·보낸 사람 이름은 값으로 그대로 넣고, 고정 문구만 사전(chrome.push.*)에서 찾는다.
 * 한국어는 옮기기 전과 같은 글자다 — tests/services/boardChatPushTitles.test.js가 고정한다.
 */
import { DEFAULT_LOCALE } from "../utils/locale.js";
import { chromeText } from "./chrome.js";

/** 방 이름표: 전체 방은 보드 이름, 팀방은 「보드 · 방」. 이름이 없을 때의 기본 낱말만 언어를 탄다. */
const roomLabel = (board, room, locale) =>
  room.isGeneral
    ? board.name || chromeText(locale, "push.boardChat")
    : `${board.name || chromeText(locale, "push.board")} · ${room.name || chromeText(locale, "push.teamRoom")}`;

const usesDefaultWord = (board, room) => !board.name || (!room.isGeneral && !room.name);

/**
 * @param {{ name?: string }} board
 * @param {{ isGeneral?: boolean, name?: string }} room
 * @param {{ userName?: string }} sender
 * @returns {{ room: string|((locale: "ko"|"en") => string), mention: (locale: "ko"|"en") => string, threadReply: (locale: "ko"|"en") => string }}
 *   `room`은 고정 문구가 없으면 글자다(받는 사람 언어를 읽지 않게).
 */
export const boardChatPushTitles = (board, room, sender) => {
  const withSender = (key) => (locale) =>
    chromeText(locale, key, { sender: `${sender.userName}`, room: roomLabel(board, room, locale) });
  return {
    room: usesDefaultWord(board, room)
      ? (locale) => roomLabel(board, room, locale)
      : roomLabel(board, room, DEFAULT_LOCALE),
    mention: withSender("push.mention"),
    threadReply: withSender("push.threadReply"),
  };
};
