import { boardAskFirst, boardlessNote } from "../lib/boardAskGuard.js";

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

it("보드를 말하지 않고 만들어 달라면 부르기 전에 board를 비우라고 알린다", async () => {
  expect((await boardlessNote({}, "수업안이랑 퀴즈 5문항 만들어 줘")).facts).toContain("board를 비운 채");
  expect(await boardlessNote({}, "과학 보드에 퀴즈 만들어 줘")).toBe("");
  expect(await boardlessNote({}, "지난 퀴즈 결과 어때?")).toBe("");
});
