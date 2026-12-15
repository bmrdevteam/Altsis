import {
  buildRoomMessageQuery,
  findMentionedParticipants,
  mentionsName,
} from "../../src/services/boardChatWorkspace.js";

describe("buildRoomMessageQuery", () => {
  it("keeps the plain room query and paging", () => {
    const before = "2026-12-01T00:00:00.000Z";
    expect(buildRoomMessageQuery("r1", { before })).toEqual({
      room: "r1",
      createdAt: { $lt: new Date(before) },
    });
    expect(buildRoomMessageQuery("r1", { q: "   " })).toEqual({ room: "r1" });
  });

  it("searches text messages with the words escaped", () => {
    const query = buildRoomMessageQuery("r1", { q: " 회의(3시) " });
    expect(query.content).toEqual({ $regex: "회의\\(3시\\)", $options: "i" });
    expect(query.isDeleted).toEqual({ $ne: true });
    expect(query.messageType).toBe("text");
  });
});

describe("mentions", () => {
  it("matches @name only as a whole name", () => {
    expect(mentionsName("@김하늘 확인 부탁해요", "김하늘")).toBe(true);
    expect(mentionsName("@김하늘님 확인", "김하늘")).toBe(true);
    expect(mentionsName("회의 끝 @김하늘", "김하늘")).toBe(true);
    expect(mentionsName("@김하늘별 확인", "김하늘")).toBe(false);
    expect(mentionsName("김하늘 확인", "김하늘")).toBe(false);
  });

  it("finds mentioned participants but not the sender", () => {
    const participants = [
      { user: "a", userName: "김하늘" },
      { user: "b", userName: "이바다" },
      { user: "c", userName: "박산" },
    ];
    const found = findMentionedParticipants(
      "@김하늘 @이바다 자료 올렸어요",
      participants,
      "b"
    );
    expect(found.map((p) => p.user)).toEqual(["a"]);
  });
});
