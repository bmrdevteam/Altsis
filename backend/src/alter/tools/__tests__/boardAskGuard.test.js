import { boardAskFirst } from "../lib/boardAskGuard.js";

const ctx = (names = ["create_activity"]) => ({ turnFacts: { hasTool: (name) => names.includes(name) } });
const ASK = { question: "이 퀴즈 활동을 어느 보드에 만들까요? 보드 이름을 알려 주세요.", options: [{ label: "보드 이름 적기" }], nextTool: "create_activity" };

describe("보드를 말로 묻기 전에 만들기 도구를 부르게 한다", () => {
  it("한 번만 돌려보낸다", () => {
    const at = ctx();
    expect(boardAskFirst(at, ASK)).toMatchObject({ redo: true, redoWith: "create_activity" });
    expect(boardAskFirst(at, ASK)).toBeNull();
  });
  it("찾아 둔 보드 가운데 고르는 물음, 다른 도구의 물음, 만들기 도구가 없는 턴은 그대로 둔다", () => {
    expect(boardAskFirst(ctx(), { ...ASK, options: [{ label: "가", ref: "1" }, { label: "나", ref: "2" }] })).toBeNull();
    expect(boardAskFirst(ctx(), { ...ASK, nextTool: "delete_board" })).toBeNull();
    expect(boardAskFirst(ctx([]), ASK)).toBeNull();
    expect(boardAskFirst(ctx(), { ...ASK, question: "마감은 언제인가요?" })).toBeNull();
  });
});
