import { attachNextSteps, missedStepsNote } from "../../tools/lib/afterSaveSteps.js";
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
    writeTurn.plan = { steps: [{ status: "pending", quote: "'둘째 45R'을 이 순서대로 추가해 줘" }] };
    expect(leftOutNames(env)).toEqual([]);
    // 건너뛴 단계는 이어 하지 않으니 밝힌다(#1833).
    writeTurn.plan = { steps: [{ status: "skipped", quote: "'둘째 45R'을 이 순서대로 추가해 줘" }] };
    expect(leftOutNames(env)).toEqual(["둘째 45R"]);
  });
  it("첫 호출에 적은 남은 일이 붙지 않으면(계획 실패) 알림 줄 없이 사라지지 않게 카드에 없는 일을 적어 둔다(#1833)", async () => {
    const move = "방금 만든 '글D' 글을 '보드B' 보드로 옮기고, 옮긴 글에 '이동 후 댓글 1828' 댓글 달아 줘";
    const item = { toolName: "write_post", title: "글 옮기기", summary: "「글D」를 「보드B」로", input: { action: "move", post: "글D", to: "보드B" } };
    const writeTurn = { issued: true, cardId: "c1", items: [item] };
    // 사용자 말에 없는 quote라 계획이 서지 않는다.
    const ctx = { userMessage: move, writeTurn, nextSteps: [{ tool: "comment_post", purpose: "댓글 달기", quote: "새 글에 댓글을 단다" }] };
    const note = await attachNextSteps(ctx, () => ({ name: "comment_post", readOnly: false }));
    expect(note).toContain("붙이지 않았습니다");
    const env = { ctx, input: { message: move }, writeTurn };
    expect(withLeftOut({ text: "옮기기 카드를 준비했습니다.", confirmation: { id: "c1" } }, env).text).toContain("「이동 후 댓글 1828」");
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

describe("카드와 남은 단계에 없는 공개·지우기 밝히기(#1927 61R)", () => {
  const ask = "보드에 비공개 글 '세 단계'를 본문 '첫본문'으로 쓰고, 그 글을 공개로 바꾸고, 그 글에 댓글 '첫댓글'을 달아 줘.";
  const item = { toolName: "write_post", title: "보드 글쓰기", input: { title: "세 단계", content: "첫본문" } };
  const run = (writeTurn) => withLeftOut({ text: "글 카드를 준비했습니다.", confirmation: { id: "c1" } }, { ctx: { userMessage: ask, writeTurn }, input: { message: ask }, writeTurn }).text;
  it("공개 단계가 빠지면 밝힌다", () => {
    expect(run({ issued: true, items: [item] })).toContain("공개로 바꾸기");
  });
  it("공개 단계가 붙었거나 카드가 공개하면 밝히지 않는다", () => {
    expect(run({ issued: true, items: [item], plan: { steps: [{ status: "pending", quote: "그 글을 공개로 바꾸고" }] } })).not.toContain("공개로 바꾸기");
    expect(run({ issued: true, items: [{ ...item, input: { ...item.input, publish: true } }] })).not.toContain("공개로 바꾸기");
  });
  it("고치기 카드(pin)와 비공개만 말한 요청은 밝히지 않는다", () => {
    expect(run({ issued: true, items: [{ ...item, pin: { id: "p1" } }] })).not.toContain("공개로 바꾸기");
    const priv = "비공개 글 '가'를 써 줘";
    const text = withLeftOut({ text: "카드", confirmation: { id: "c1" } }, { ctx: { userMessage: priv }, input: { message: priv }, writeTurn: { issued: true, items: [item] } }).text;
    expect(text).toBe("카드");
  });
});
