import { applyThreadCount } from "./useBoardChatThreads";
import { TChatMessage } from "types/chat";

const msg = (id: string, extra: Partial<TChatMessage> = {}) =>
  ({ _id: id, content: id, ...extra } as TChatMessage);

describe("applyThreadCount", () => {
  it("원글의 답글 수와 마지막 답글 시각만 바꾼다", () => {
    const list = [msg("a"), msg("b", { threadReplyCount: 1 })];
    const next = applyThreadCount(list, "b", 2, "2026-12-17T01:00:00.000Z");
    expect(next[0]).toBe(list[0]);
    expect(next[1].threadReplyCount).toBe(2);
    expect(next[1].threadLastReplyAt).toBe("2026-12-17T01:00:00.000Z");
    expect(next[1].content).toBe("b");
  });

  it("목록에 없는 원글이면 그대로 둔다", () => {
    const list = [msg("a")];
    const next = applyThreadCount(list, "zzz", 3, "2026-12-17T01:00:00.000Z");
    expect(next).toEqual(list);
  });
});
