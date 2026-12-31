/** 「○○ 보드 열어 줘」는 모델 없이 그 보드를 연다(runners/chat/boardOpen.js). */
import { asksForScreen, boardAsked, guideContentsAsked, boardsAsked, screenAsked } from "../../../routing/screenSkill.js";
import { openAsked, quickFirst } from "../../../../routes/alterTurnSkill.js";
import { pageNamed } from "../../../tools/lib/guidePick.js";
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
  ["진로 보드로 가 줘", "진로"],
  ["진로 보드로 가자", "진로"],
  ["진로 보드로 넘어가 줘", "진로"],
  ["진로 보드로 가자고 안내해 줘", ""],
  ["진로 보드로 가정통신문 보내 줘", ""],
  ["진로 보드로 가져와 줘", ""],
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
  ["진로 보드로 가 줘", "b3"],
])("모델 없이 그 보드를 연다: %s", async (message, id) => {
  const { out, generate } = await ask(message);
  expect(generate).not.toHaveBeenCalled();
  expect(out).toMatchObject({ links: [{ kind: "page", path: `/boards/${id}` }], usage: null });
  expect(openAsked(out, message).open).toMatchObject({ path: `/boards/${id}`, skill: "" });
});

test.each(["새 보드 열어 줘", "새 과학 보드 열어 줘", "체육 보드 열어 줘"])("하나로 정해지지 않으면 넘긴다: %s", async (message) => {
  expect((await ask(message)).out.passed).toBe(true);
});

test.each([
  ["진로 수업 활동 보드로 이동해줘", ["b3"]],
  ["2학년 심화 과학 보드로 가 줘", ["b2"]],
  ["과학 보드 열어 줘", ["b1", "b2"]],
])("이름이 꼭 같지 않으면 비슷한 보드를 열거나 고르게 한다: %s", async (message, ids) => {
  const { out, generate } = await ask(message);
  expect(generate).not.toHaveBeenCalled();
  expect(out.links.map((link) => link.path)).toEqual(ids.map((id) => `/boards/${id}`));
  expect(Boolean(openAsked(out, message).open)).toBe(ids.length === 1);
});

test("비슷한 보드도 없으면 에이전트로 넘기지 않고 보드 화면을 권한다", async () => {
  const { out, generate } = await ask("체육 보드로 이동해 줘");
  expect(generate).not.toHaveBeenCalled();
  expect(out).toMatchObject({ links: [{ path: "/boards" }], usage: null });
  expect(openAsked(out, "체육 보드로 이동해 줘").open).toBeUndefined();
});

test("챗봇은 보드를 여는 말을 먼저 돌려 보고, 다른 화면 바로가기로는 옮기지 않는다", async () => {
  const run = jest.fn(async () => ({ text: "보드를 엽니다", links: [] }));
  expect((await quickFirst(run, { runAs: "chat", message: "진로 보드 열어 줘" })).result.text).toBe("보드를 엽니다");
  expect((await quickFirst(run, { runAs: "chat", message: "보드 열어 줘" })).result.text).toBe("보드를 엽니다");
  const elsewhere = { text: "답", links: [{ kind: "page", title: "목표", path: "/goals" }] };
  expect(openAsked(elsewhere, "진로 보드 열어 줘").open).toBeUndefined();
});

test.each([
  ["수강 현황 화면 열어 줘", "수강 현황"],
  ["할 일 탭을 열어 주세요", "할 일"],
  ["드라이브 탭으로 이동해 줘", "드라이브"],
  ["수강 현황 화면 열어서 2학년 명단을 표로 만들어 줘", ""],
  ["글을 쓰고, 목표 화면 열어 줘", ""],
  ["수강 현황 화면은 어디야?", ""],
])("부른 화면: %s → %s", (message, name) => {
  expect(screenAsked(message)).toBe(name);
});

test.each([
  ["수강 현황 화면 열어 줘", "/courses#enrolled"],
  ["담당 수업 화면 열어 줘", "/courses#mentoring"],
  ["할 일 탭으로 이동해 줘", "/boards#todos"],
  ["테마 설정 화면 열어 줘", "/settings?tab=theme"],
  ["설정 알림 탭 열어 줘", "/settings?tab=notification"],
  ["목표 화면 열어 줘", "/goals"],
  ["시간표 탭으로 이동해 줘", "/courses#timetable"],
  ["결재 탭으로 이동해 줘", "/docs#approvals"],
  ["수강 현황 화면으로 가 줘", "/courses#enrolled"],
  ["보드 열어 줘", "/boards"],
  ["보드를 열어 주세요", "/boards"],
  ["보드로 가 줘", "/boards"],
  ["수강 현황 화면으로 넘어가자", "/courses#enrolled"],
])("이름이 같은 화면을 모델 없이 연다: %s", async (message, path) => {
  const { out, generate } = await ask(message);
  expect(generate).not.toHaveBeenCalled();
  expect(out).toMatchObject({ links: [{ kind: "page", path }], usage: null });
  expect(openAsked(out, message).open).toMatchObject({ path });
});

test.each(["전체 목차 열어 줘", "안내 전체 목차 보여 줘", "안내 목차 열어 줘", "안내 목차로 이동해 줘"])("안내의 전체 목차를 모델 없이 연다(#3223 137묶음): %s", async (message) => {
  const { out, generate } = await ask(message);
  expect(generate).not.toHaveBeenCalled();
  expect(out.links).toEqual([{ kind: "page", title: "안내 › 전체 목차", path: "/guide?doc=" }]);
  expect(openAsked(out, message).open).toMatchObject({ path: "/guide?doc=" });
});

test.each(["전체 목차 보여 줘", "목차 열어 줘", "보고서 목차 만들어 줘", "안내문 목차 써 줘", "안내 목차가 뭐야?"])("안내의 목차를 여는 말이 아니다: %s", (message) => {
  expect(guideContentsAsked(message)).toBe(false);
});

test("꼭 같은 이름이 없거나 이 사람이 열 수 없는 화면은 안내 스킬이 받는다", () => {
  const teacher = { user: { auth: "member" }, school: {}, registration: { role: "teacher" } };
  expect(pageNamed("결재", teacher)).toBeNull();
  expect(pageNamed("현황", teacher)).toBeNull();
  expect(pageNamed("", teacher)).toBeNull();
  expect(pageNamed("담당 수업", { ...teacher, registration: { role: "student" } })).toBeNull();
  expect(pageNamed("학교 관리", teacher)).toBeNull();
  expect(pageNamed("드라이브", { ...teacher, school: { academyFeatures: { driveEnabled: false } } })).toBeNull();
});

test.each(["보드에 있는 신청 열어 줘", "새 보드 열어 줘", "보드에 글 올려 줘", "보드가 뭐야?"])("보드 화면을 여는 말이 아니다: %s", (message) => {
  expect(boardsAsked(message)).toBe("");
});

test("탭을 열라는 말도 화면을 여는 말이다", () => {
  expect(asksForScreen("출력 양식 탭 열어 줘")).toBe(true);
  expect(asksForScreen("평가 탭에 글을 써 줘")).toBe(false);
});
