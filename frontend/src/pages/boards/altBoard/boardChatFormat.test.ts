import { TChatMessage } from "types/chat";
import { isGroupStart, mergeMessages } from "./boardChatFormat";

const msg = (id: string, at: string, sender = "u1"): TChatMessage =>
  ({
    _id: id,
    room: "r",
    sender,
    senderId: sender,
    senderName: sender,
    content: id,
    messageType: "text",
    readBy: [],
    isDeleted: false,
    createdAt: at,
    updatedAt: at,
  } as TChatMessage);

describe("boardChatFormat", () => {
  it("다시 연결한 뒤 놓친 메시지를 시간순으로 합친다", () => {
    const current = [msg("a", "2026-12-15T01:00:00Z"), msg("b", "2026-12-15T01:01:00Z")];
    const latest = [msg("b", "2026-12-15T01:01:00Z"), msg("c", "2026-12-15T01:05:00Z")];
    expect(mergeMessages(current, latest).map((m) => m._id)).toEqual(["a", "b", "c"]);
  });

  it("2분 넘게 떨어지면 새 묶음", () => {
    const a = msg("a", "2026-12-15T01:00:00Z");
    expect(isGroupStart(msg("b", "2026-12-15T01:01:00Z"), a)).toBe(false);
    expect(isGroupStart(msg("c", "2026-12-15T01:03:00Z"), a)).toBe(true);
    expect(isGroupStart(msg("d", "2026-12-15T01:00:30Z", "u2"), a)).toBe(true);
  });
});
