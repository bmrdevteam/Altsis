/** 활동 하나를 만들라는 말은 짧은 호출 한 번이 문항을 쓰고 확인 카드까지 낸다. 문서와 함께 부탁하면 문서 뒤에 잇는다. */
import { findActivity, makeActivity, readMade, withActivity } from "../activityDelegate.js";
import { delegatesDoc } from "../docDelegate.js";
import { worldOf } from "../../../eval/live/worlds/index.js";

const user = { _id: "a".repeat(24), academyId: "acad", userId: "kim", userName: "김하늘", auth: "member" };
const turn = (message, { input = {}, page = {} } = {}) => {
  const { context, deps } = worldOf("makeBoard");
  return { input: { message, history: [], ...input }, ctx: { user, academyId: "acad", school: { _id: "school" }, timeZone: "Asia/Seoul", now: new Date("2026-12-26T03:00:00Z"), pageContext: { ...context, ...page }, deps } };
};
const SURVEY = { title: "방과후학교 만족도 설문", kind: "survey", questions: [{ label: "만족하나요?", type: "radio", options: ["네", "아니요"] }] };
const reply = (spec, say = "만족도를 묻는 설문입니다.") => `<<<MAKE>>>\n<<<JSON>>>\n${JSON.stringify(spec)}\n<<<SAY>>>\n${say}\n<<<END>>>`;
const says = (...texts) => {
  const seen = [];
  return { seen, complete: async (req) => (seen.push(req), { text: texts[Math.min(seen.length, texts.length) - 1], usage: { totalTokens: 1 } }) };
};
const ASK = "방과후학교 1기 끝나서 학생 만족도 설문 만들어 줘";

test("답을 표지마다 읽는다", () => {
  expect(readMade(reply(SURVEY))).toEqual({ act: "make", say: "만족도를 묻는 설문입니다.", spec: SURVEY });
  expect([readMade("<<<PASS>>>").act, readMade("그냥 쓴 글").act, readMade("<<<MAKE>>>\n<<<JSON>>>\n{깨짐").spec]).toEqual(["pass", "unread", null]);
});

test("말만 주고 한 번에 받아 비공개 활동 카드를 낸다", async () => {
  const { complete, seen } = says(reply(SURVEY));
  const out = await makeActivity({ prepared: turn(ASK), complete });
  expect(seen).toHaveLength(1);
  expect(seen[0].messages[0].content).toContain("<견본>");
  expect(out.confirmation.skillId).toBe("create_activity");
  expect(out.text).toBe("만족도를 묻는 설문입니다.\n\n확인 카드를 누르면 「2학년 수학 나눔터」 보드에 비공개로 만들어집니다. 열어 확인한 뒤 공개하면 구성원에게 보입니다.");
});

test("정답이 빠지면 까닭을 주고 다시 받는다. 끝내 안 되거나 맡을 일이 아니면 에이전트가 한다", async () => {
  const quiz = (answer) => ({ title: "분수 퀴즈", kind: "quiz", questions: [{ label: "1/2+1/2는?", type: "radio", options: ["1", "2"], ...(answer ? { answer } : {}) }] });
  const { complete, seen } = says(reply(quiz()), reply(quiz("1")));
  expect((await makeActivity({ prepared: turn("분수 퀴즈 만들어 줘"), complete })).confirmation).toBeTruthy();
  expect(seen[1].messages.at(-1).content).toContain("정답이 없습니다");
  expect(await makeActivity({ prepared: turn("분수 퀴즈 만들어 줘"), complete: says(reply(quiz())).complete })).toMatchObject({ usage: { totalTokens: 3 }, why: "no-card" });
  expect((await makeActivity({ prepared: turn(ASK), complete: says("<<<PASS>>>").complete })).why).toBe("pass");
});

test("앞 카드를 고치는 말이면 앞 카드의 값을 준다", async () => {
  const card = (toolName) => ({ openCard: { id: "c1", items: [{ toolName, input: { ...SURVEY, board: "b".repeat(24) } }] } });
  const prepared = turn("「네」를 「만족」으로 바꿔 줘", { page: card("create_activity") });
  const exam = turn("형성평가 퀴즈 3문항 만들어 줘");
  expect(findActivity({ prepared: exam })).toBeNull();
  expect(findActivity({ prepared: exam, made: true })).toEqual({ prior: null }); // 앞의 판단이 활동이라고 했다
  const found = findActivity({ prepared });
  const { complete, seen } = says(reply({ ...SURVEY, questions: [{ ...SURVEY.questions[0], options: ["만족", "아니요"] }] }));
  expect((await makeActivity({ prepared, complete, prior: found.prior })).confirmation).toBeTruthy();
  expect(seen[0].messages[0].content).toContain("<앞 카드>");
  expect(findActivity({ prepared: turn("바꿔 줘", { page: card("create_event") }) })).toBeNull();
  expect(findActivity({ prepared: turn("이 설문 언제까지야?", { page: card("create_activity") }) })).toBeNull();
});

test.each([
  ["물음", turn("이 설문 몇 명 냈어?")],
  ["활동지", turn("중1 수학 일차방정식 활동지 만들어 줘")],
  ["웹 화면", turn("분수 덧셈 연습하는 웹 퀴즈 만들어 줘")],
  ["시험지", turn("중3 이차방정식 시험지 만들어 줘")],
  ["신청서를 내는 일", turn("현장체험학습 신청서 써 줘")],
  ["첨부", turn(ASK, { input: { attachments: [{ key: "a" }] } })],
  ["연 활동", turn(ASK, { page: { pageType: "activity" } })],
  ["다른 언어", turn("Make a survey for parents")],
])("맡지 않는다: %s", (_name, prepared) => {
  expect(findActivity({ prepared })).toBeNull();
});

test("문서와 활동 하나를 함께 부탁하면 문서를 먼저 쓰고, 그 문서를 보고 활동 카드를 잇는다", async () => {
  const templates = jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
  const prepared = turn("공개수업의 날 운영 계획서, 학부모 안내문, 참가 신청 받을 활동까지 준비해 줘.");
  const judge = says(JSON.stringify({ documents: ["운영 계획서", "학부모 안내문"], activity: "참가 신청", other: false, needs_lookup: false }));
  expect(await delegatesDoc({ prepared, complete: judge.complete })).toMatchObject({ yes: true, parts: ["운영 계획서", "학부모 안내문"], activity: "참가 신청" });
  templates.mockRestore();
  const write = async () => ({ text: "문서입니다.", usage: { totalTokens: 1 }, draft: { title: "안내문", content: "신청 마감 1월 29일", earlier: [{ title: "계획서", content: "2월 5일" }] } });
  const { complete, seen } = says(reply({ ...SURVEY, kind: "application", title: "공개수업 참가 신청" }, "참가 신청입니다."));
  const out = await withActivity({ prepared, complete, write, name: "참가 신청" });
  expect(seen[0].messages[0].content).toContain("신청 마감 1월 29일");
  expect(seen[0].messages[0].content).toContain("2월 5일");
  expect([out.draft.title, out.confirmation.skillId, out.toolNames]).toEqual(["안내문", "create_activity", ["use_skill", "create_activity"]]);
  const failed = await withActivity({ prepared, complete: says("<<<PASS>>>").complete, write, name: "참가 신청" });
  expect(failed.text).toContain("활동 카드는 이번에 만들지 못했습니다");
  expect(failed.confirmation).toBeUndefined();
  expect(await withActivity({ prepared, complete, write: async () => null, name: "참가 신청" })).toBeNull();
});

test("모델이 답을 거절해 빈 글이 오면 넘긴 것과 가려 까닭을 남긴다", async () => {
  const complete = async () => ({ text: "", usage: null, finish: "refusal-reasoning_extraction" });
  const out = await makeActivity({ prepared: turn("일차함수 퀴즈 활동 만들어 줘"), complete });
  expect(out.why).toBe("unread:refusal-reasoning_extraction");
});
