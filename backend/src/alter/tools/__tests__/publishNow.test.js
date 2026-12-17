/**
 * 새 글·활동을 지금 공개로 만들라는 말인가(#787 #1757). 모델이 같은 요청을 남은 일(next_steps)로 적어도 지금 공개다.
 */
import { asksToPublishNew, draftInsteadNote } from "../defs/writePost.tool.js";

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

describe("draftInsteadNote (#1757 50R)", () => {
  test("모델이 공개로 넣었는데 초안이면 답에서 공개라고 하지 말라고 적는다", () => {
    const ask = "이 보드에 '[피클 시험] 50R 공개 글D'를 새로 써 줘. 본문은 '공개 점검이야. 공개로 올려 줘.'";
    const note = draftInsteadNote(true, false, ask);
    expect(note).toMatch(/비공개 초안 카드입니다/);
    expect(note).toMatch(/따옴표 안의 「공개」 말은 본문/);
  });
  test("공개로 정했거나 모델도 공개로 넣지 않았으면 아무것도 적지 않는다", () => {
    expect(draftInsteadNote(true, true, "공개로 올려 줘")).toBe("");
    expect(draftInsteadNote(undefined, false, "써 줘")).toBe("");
  });
});
