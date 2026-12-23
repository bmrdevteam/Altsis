/**
 * 보드 채팅 푸시 제목: 한국어 받는 사람(과 스위치 꺼진 학원)은 옮기기 전과 같은 글자,
 * 영어 받는 사람은 고정 문구만 영어로(이름·방 이름은 그대로) 받는다(#2687).
 */
import { sendBoardChatPushes } from "../../src/services/boardChatWorkspace.js";
import { sendThreadReplyPushes } from "../../src/services/boardChatThreads.js";
import { sendChatWebPushes } from "../../src/services/webPush.js";

jest.mock("../../src/services/webPush.js", () => ({ sendChatWebPushes: jest.fn() }));
jest.mock("../../src/_s3/fileBucket.js", () => ({ signUrlForView: jest.fn() }));

beforeEach(() => {
  sendChatWebPushes.mockImplementation(() => Promise.resolve());
});

const participants = [
  { user: "u1", userId: "a", userName: "김하늘" },
  { user: "u2", userId: "b", userName: "이바다" },
  { user: "u3", userId: "c", userName: "최나무" },
];
const sender = { _id: "u1", userName: "김하늘" };
const textOf = (title, locale) => (typeof title === "function" ? title(locale) : title);

/** [언급 제목, 방 제목] — 방에 보낸 메시지 */
const roomTitles = (board, room, locale) => {
  sendChatWebPushes.mockClear();
  sendBoardChatPushes({
    academyId: "ac",
    board: { _id: "bd", ...board },
    room: { _id: "r1", participants, ...room },
    sender,
    recipients: [participants[1], participants[2]],
    content: "@이바다 확인해 주세요",
    body: "확인",
  });
  return sendChatWebPushes.mock.calls.map((call) => textOf(call[0].title, locale));
};

/** [언급 제목, 스레드 답글 제목] — 스레드 답글 */
const threadTitles = (board, room, locale) => {
  sendChatWebPushes.mockClear();
  sendThreadReplyPushes({
    academyId: "ac",
    board: { _id: "bd", ...board },
    room: { _id: "r1", participants, ...room },
    sender,
    followers: [participants[2]],
    content: "@이바다 확인해 주세요",
  });
  return sendChatWebPushes.mock.calls.map((call) => textOf(call[0].title, locale));
};

const CASES = [
  ["전체 방", { name: "개발팀" }, { isGeneral: true }, "개발팀", "개발팀"],
  ["전체 방(보드 이름 없음)", {}, { isGeneral: true }, "보드 채팅", "Board chat"],
  ["팀방", { name: "개발팀" }, { name: "기획" }, "개발팀 · 기획", "개발팀 · 기획"],
  ["팀방(이름 없음)", {}, {}, "보드 · 팀방", "Board · Team room"],
  ["팀방(방 이름만 없음)", { name: "개발팀" }, {}, "개발팀 · 팀방", "개발팀 · Team room"],
];

describe("보드 채팅 푸시 제목", () => {
  test.each(CASES)("%s: 한국어는 옮기기 전 글자 그대로", (_name, board, room, ko) => {
    expect(roomTitles(board, room, "ko")).toEqual([`김하늘님이 회원님을 언급했어요 · ${ko}`, ko]);
    expect(threadTitles(board, room, "ko")).toEqual([
      `김하늘님이 회원님을 언급했어요 · ${ko}`,
      `김하늘님의 스레드 답글 · ${ko}`,
    ]);
  });

  test.each(CASES)("%s: 영어는 고정 문구만 영어다", (_name, board, room, _ko, en) => {
    expect(roomTitles(board, room, "en")).toEqual([`김하늘 mentioned you · ${en}`, en]);
    expect(threadTitles(board, room, "en")).toEqual([
      `김하늘 mentioned you · ${en}`,
      `김하늘 replied in a thread · ${en}`,
    ]);
  });

  test("고정 문구가 없는 방 제목은 글자로 넘긴다(언어를 읽지 않는다)", () => {
    sendChatWebPushes.mockClear();
    sendBoardChatPushes({
      academyId: "ac",
      board: { _id: "bd", name: "개발팀" },
      room: { _id: "r1", participants, name: "기획" },
      sender,
      recipients: [participants[2]],
      content: "안녕하세요",
      body: "안녕",
    });
    expect(sendChatWebPushes.mock.calls[0][0].title).toBe("개발팀 · 기획");
  });
});
