/** 새 문서 한 편만 쓰면 되는 말은 문서 스킬이 하고, 나머지는 예전처럼 에이전트가 한다. */
import {
  blanksIn,
  delegableKind,
  delegatesDoc,
  writeDelegated,
} from "../docDelegate.js";

const ASK = "독서 캠프 결과 보고서 써 줘. 참가 29명, 도서 298,000원.";
const turn = (message = ASK, { input = {}, ctx = {} } = {}) => ({
  input: { message, history: [], ...input },
  ctx: { deps: { templates: async () => [] }, user: { _id: "u" }, ...ctx },
});
const says = (only_new_document, needs_lookup) => async () => ({
  text: JSON.stringify({ only_new_document, needs_lookup }),
  usage: { promptTokens: 1 },
});

test.each([
  [ASK, "report"],
  ["2학년 진로 체험 가정통신문 써 줘. 4월 16일 금요일.", "parent-letter"],
  ["중1 사회 등고선 45분 수업안 짜 줘", "lesson-plan"],
  ["회의록 써 줘", "minutes"],
  ["청소년수련관에 보낼 협조 공문 써 줘. 2027년 2월 4일 목요일 오후 2시.", "official-letter"],
  ["가온이 어머니께 보낼 글로 써 줘. 2교시쯤 엎드림. 발표는 전보다 잘함.", "any"],
])("%s → 맡길 수 있는 종류", (message, kind) => {
  expect(delegableKind(turn(message))).toBe(kind);
});

test.each([
  ["낼 양식이 있는 품의", turn("과학실 물품 구입 품의서 써 줘")],
  ["활동", turn("일차함수 퀴즈 활동 만들어 줘")],
  ["영어로 쓸 글", turn("가정통신문을 영어로 써 줘. 4월 16일 휴업")],
  ["템플릿을 말함", turn("보고서 템플릿으로 써 줘")],
  ["묻는 말", turn("결과 보고서에는 뭐가 들어가?")],
  ["첨부가 있음", turn(ASK, { input: { attachments: [{ name: "a.pdf" }] } })],
  [
    "문서 편집 화면",
    turn(ASK, { ctx: { pageContext: { pageType: "document" } } }),
  ],
])("%s은 모델에 묻지도 않고 에이전트가 한다", async (_name, prepared) => {
  let calls = 0;
  const out = await delegatesDoc({
    prepared,
    complete: async () => {
      calls += 1;
      return { text: "{}" };
    },
  });
  expect(out.yes).toBe(false);
  expect(calls).toBe(0);
});

test("판단이 새 문서 하나이고 찾아볼 것이 없을 때만 맡긴다. 못 읽은 답·오류는 에이전트가 한다", async () => {
  const ask = (complete) =>
    delegatesDoc({
      prepared: turn(ASK, { ctx: { user: null } }),
      complete,
    }).then((out) => out.yes);
  const templates = jest.spyOn(
    await import("../../../tools/lib/docTemplate.js"),
    "hasSchoolTemplate",
  );
  templates.mockResolvedValue(false);
  expect(await ask(says(true, false))).toBe(true);
  expect(await ask(says(true, true))).toBe(false);
  expect(await ask(says(false, false))).toBe(false);
  expect(await ask(async () => ({ text: "잘 모르겠습니다" }))).toBe(false);
  expect(
    await ask(async () => {
      throw new Error("down");
    }),
  ).toBe(false);
  templates.mockResolvedValue(true); // 학교 템플릿이 있으면 그 꼴이 먼저다
  expect(await ask(says(true, false))).toBe(false);
  templates.mockRestore();
});

test("앞 대화를 자료로 넘기고, 비운 칸을 답에 알린다", async () => {
  const seen = [];
  const history = [
    { role: "user", content: "캠프 장소는 도서관이야." },
    { role: "assistant", content: "네, 도서관으로 정리했습니다." },
  ];
  const dispatch = async (args) => {
    seen.push(args);
    return {
      text: "만들었습니다.",
      draft: {
        kind: "document",
        title: "보고",
        content: "| 항목 | 내용 |\n| --- | --- |\n| 담당 | (선생님이 채움) |",
      },
    };
  };
  const out = await writeDelegated({
    prepared: turn(ASK, { input: { history } }),
    skillGate: {},
    dispatch,
  });
  expect(seen[0]).toMatchObject({ skillId: "document-draft", request: ASK });
  expect(seen[0].ctx.pageContext.sourceText).toContain("도서관");
  expect(out.text).toContain("담당");
  expect(out.draft.title).toBe("보고");
});

test("초안이 없거나 스킬이 실패하면 null", async () => {
  const prepared = turn();
  expect(
    await writeDelegated({
      prepared,
      skillGate: {},
      dispatch: async () => ({ text: "물음", draft: null }),
    }),
  ).toBeNull();
  expect(
    await writeDelegated({
      prepared,
      skillGate: {},
      dispatch: async () => {
        throw new Error("x");
      },
    }),
  ).toBeNull();
});

test("비운 칸의 이름", () => {
  expect(
    blanksIn("- **준비물**: (선생님이 채움)\n| 단원 | (선생님이 채움) |\n본문"),
  ).toEqual(["준비물", "단원"]);
});
