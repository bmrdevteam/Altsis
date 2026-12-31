/** 「○○ 보드 열어 줘」는 모델 없이 그 보드를 연다(runners/chat/boardOpen.js). */
import { boardAsked } from "../../../routing/screenSkill.js";
import { openAsked, quickFirst } from "../../../../routes/alterTurnSkill.js";
import * as boardPosts from "../../../tools/lib/boardPosts.js";
import { runChatAgent } from "../run.js";

const BOARDS = ["가정통신문", "2학년 과학", "2학년 과학 심화", "진로 보드"].map((name, i) => ({ board: { _id: `b${i}`, name }, role: "teacher" }));
beforeEach(() => {
  jest.spyOn(boardPosts, "loadReadableBoards").mockResolvedValue(BOARDS);
});

const ask = (message) => {
  const generate = jest.fn(async () => ({ text: "에이전트 답", toolCalls: [], usage: { totalTokens: 1 } }));
  const run = runChatAgent({
    academyId: "a",
    academy: { boardEnabled: true, plans: { shift: { enabled: true } } },
    school: { _id: "s" },
    registration: { role: "teacher" },
    user: { _id: "u", auth: "member" },
    context: { quickOnly: true },
    message,
    generate,
  });
  return run.then((out) => ({ out, generate }));
};

test.each([
  ["가정통신문 보드 열어 줘", "가정통신문"],
  ["「2학년 과학」 보드를 열어 주세요", "「2학년 과학」"],
  ["진로 보드로 이동해 줘", "진로"],
  ["진로 보드 화면 열어줘", "진로"],
  ["보드 열어 줘", ""],
  ["보드에 있는 신청 열어 줘", ""],
  ["진로 보드에 새 활동을 만들고 신청을 열어 줘", ""],
  ["공지를 쓰고, 진로 보드 열어 줘", ""],
  ["진로 보드에 글 올려 줘", ""],
])("부른 보드: %s → %s", (message, name) => {
  expect(boardAsked(message)).toBe(name);
});

test.each([
  ["가정통신문 보드 열어 줘", "b0"],
  ["2학년 과학 보드 열어 줘", "b1"],
  ["과학 심화 보드 열어 줘", "b2"],
  ["진로 보드로 이동해 줘", "b3"],
])("모델 없이 그 보드를 연다: %s", async (message, id) => {
  const { out, generate } = await ask(message);
  expect(generate).not.toHaveBeenCalled();
  expect(out).toMatchObject({ links: [{ kind: "page", path: `/boards/${id}` }], usage: null });
  expect(openAsked(out, message).open).toMatchObject({ path: `/boards/${id}`, skill: "" });
});

test.each(["새 보드 열어 줘", "과학 보드 열어 줘", "체육 보드 열어 줘"])("하나로 정해지지 않으면 넘긴다: %s", async (message) => {
  expect((await ask(message)).out.passed).toBe(true);
});

test("챗봇은 보드를 여는 말을 먼저 돌려 보고, 다른 화면 바로가기로는 옮기지 않는다", async () => {
  const run = jest.fn(async () => ({ text: "보드를 엽니다", links: [] }));
  expect((await quickFirst(run, { runAs: "chat", message: "진로 보드 열어 줘" })).result.text).toBe("보드를 엽니다");
  const elsewhere = { text: "답", links: [{ kind: "page", title: "목표", path: "/goals" }] };
  expect(openAsked(elsewhere, "진로 보드 열어 줘").open).toBeUndefined();
});
