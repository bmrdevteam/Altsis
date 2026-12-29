import { TChatParticipant } from "types/chat";
import { replierFaces } from "./BoardChatThreadLink";
import { applyThreadCount } from "./useBoardChatThreads";

const member = (user: string) =>
  ({ user, userId: user, userName: user, joinedAt: "" } as TChatParticipant);

describe("스레드 표시의 답글 단 사람 사진", () => {
  it("최근 순서를 지키고, 방을 나간 사람은 빼고, 3명까지만 보인다", () => {
    const members = ["a", "b", "c", "d"].map(member);
    expect(replierFaces(["c", "x", "a", "b", "d"], members).map((p) => p.user)).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(replierFaces(undefined, members)).toEqual([]);
  });

  it("답글 수를 바꿀 때 답글 단 사람 목록도 함께 바꾸고, 없으면 그대로 둔다", () => {
    const base = [{ _id: "p", threadRepliers: ["a"] }] as never[];
    expect(applyThreadCount(base, "p", 2, "t", ["b", "a"])[0]).toMatchObject({
      threadReplyCount: 2,
      threadRepliers: ["b", "a"],
    });
    expect(applyThreadCount(base, "p", 2, "t")[0]).toMatchObject({ threadRepliers: ["a"] });
  });
});
