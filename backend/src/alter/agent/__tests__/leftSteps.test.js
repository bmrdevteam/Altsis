import { missedStepsNote } from "../../tools/lib/afterSaveSteps.js";
import { leftOutNames, withLeftOut } from "../leftSteps.js";
import { OUTCOME_STEP } from "../outcomeCheck.js";

describe("카드에 없는 따옴표 일 밝히기(#1494 #1720 45R)", () => {
  const ask = "이 보드에 비공개 글 '[피클 시험] 45R 댓글순서'를 본문 '순서 확인'으로 작성하고, 그 글에 댓글 '첫째 45R'과 '둘째 45R'을 이 순서대로 추가해 줘.";
  const postItem = { toolName: "write_post", title: "보드 글쓰기", summary: "「[피클 시험] 45R 댓글순서」 글", input: { title: "[피클 시험] 45R 댓글순서", content: "순서 확인" } };
  it("남은 단계 없이 끝난 카드 답에 빠진 일을 밝히고, 같은 카드에 더 담았거나 계획이 붙었으면 밝히지 않는다", () => {
    const writeTurn = { issued: true, items: [postItem] };
    const ctx = { userMessage: ask, writeTurn };
    missedStepsNote(ctx, postItem);
    const env = { ctx, input: { message: ask }, writeTurn };
    const result = withLeftOut({ text: "글 카드를 준비했습니다.", confirmation: { id: "c1" } }, env);
    expect(result.text).toContain("확인 카드에 들어 있지 않은 것: 「첫째 45R」, 「둘째 45R」");
    writeTurn.items = [postItem, { toolName: "comment_post", input: { content: "첫째 45R" } }];
    expect(leftOutNames(env)).toEqual(["둘째 45R"]);
    writeTurn.plan = { steps: [] };
    expect(leftOutNames(env)).toEqual([]);
  });
  it("결과 확인 단계가 카드 답 끝에 붙인다", async () => {
    const writeTurn = { issued: true, items: [postItem] };
    const ctx = { userMessage: ask, writeTurn };
    missedStepsNote(ctx, postItem);
    const env = { ctx, input: { message: ask }, writeTurn, mode: "run" };
    const state = await OUTCOME_STEP.run({ result: { text: "글 카드를 준비했습니다.", confirmation: { id: "c1" } } }, env);
    expect(state.result.text).toMatch(/「둘째 45R」\. 카드를 누른 뒤/);
  });
});
