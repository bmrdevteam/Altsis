/**
 * 새 글·활동을 지금 공개로 만들라는 말인가(#787 #1757). 모델이 같은 요청을 남은 일(next_steps)로 적어도 지금 공개다.
 */
import { asksToPublishNew } from "../defs/writePost.tool.js";

describe("asksToPublishNew", () => {
  test("남은 일에 같은 「공개로 올려 줘」가 있어도 지금 공개로 만든다(#1757 49R)", () => {
    const ask = "이 보드에 [피클 시험] 49R 공개 글을 공개로 올려 줘.";
    expect(asksToPublishNew(ask, { nextSteps: [{ tool: "write_post", quote: ask }] })).toBe(true);
    expect(asksToPublishNew("바로 공개로 만들어 줘", { nextSteps: [{ tool: "create_activity", quote: "바로 공개로 만들어 줘" }] })).toBe(true);
  });

  test("만든 뒤 공개로 바꾸라는 남은 일이면 지금은 비공개 초안이다(#866)", () => {
    const ask = "글을 만들고 저장되면 공개로 바꿔 줘";
    expect(asksToPublishNew(ask, { nextSteps: [{ tool: "write_post", quote: "저장되면 공개로 바꿔 줘" }] })).toBe(false);
  });
});
