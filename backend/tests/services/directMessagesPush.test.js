/**
 * 채팅 푸시 제목: 이름이 있으면 그 이름 그대로, 없을 때의 기본 낱말만 받는 사람 언어로(#2687).
 */
import { deliverChatMessage } from "../../src/services/directMessages.js";
import { sendChatWebPushes } from "../../src/services/webPush.js";

jest.mock("../../src/services/webPush.js", () => ({ sendChatWebPushes: jest.fn() }));
jest.mock("../../src/events/domainEvents.js", () => ({ emitDomainEvent: jest.fn() }));
jest.mock("../../src/utils/chatIoRef.js", () => ({ getChatIo: jest.fn() }));
jest.mock("../../src/models/index.js", () => ({ ChatMessage: jest.fn(), ChatRoom: jest.fn() }));

const titleFor = async (room, sender) => {
  sendChatWebPushes.mockResolvedValue({ sent: 0 });
  await deliverChatMessage({
    academyId: "acad",
    room: { _id: "r1", participants: [{ user: "u1", userId: "a" }, { user: "u2", userId: "b" }], save: async () => {}, ...room },
    sender: { _id: "u1", ...sender },
    message: { _id: "m1" },
    messageObj: {},
    lastMessageContent: "안녕",
  });
  return sendChatWebPushes.mock.calls.at(-1)[0].title;
};

describe("채팅 푸시 제목", () => {
  test("이름이 있으면 그대로다(1:1은 보낸 사람, 그룹은 방 이름 → 보낸 사람)", async () => {
    expect(await titleFor({ type: "direct" }, { userName: "김하늘" })).toBe("김하늘");
    expect(await titleFor({ type: "group", name: "3반" }, { userName: "김하늘" })).toBe("3반");
    expect(await titleFor({ type: "group" }, { userName: "김하늘" })).toBe("김하늘");
  });

  test("이름이 없으면 기본 낱말을 받는 사람 언어로 만든다(한국어는 전과 같은 글자)", async () => {
    const direct = await titleFor({ type: "direct" }, {});
    expect([direct("ko"), direct("en")]).toEqual(["새 메시지", "New message"]);
    const group = await titleFor({ type: "group" }, {});
    expect([group("ko"), group("en")]).toEqual(["그룹 채팅", "Group chat"]);
  });
});
