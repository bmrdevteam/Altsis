/** 채점해 달라는 말은 에이전트가 돌기 전에 채점할 것을 정하고, 짧은 호출 한 번이 점수를 매긴다. */
import { findGrading, gradeNow, readGrades } from "../gradeDelegate.js";
import { gradeAnswer, gradeIssue, hasGradeTable } from "../gradeTable.js";
import { worldOf } from "../../../eval/live/worlds/index.js";

const user = { _id: "a".repeat(24), academyId: "acad", userId: "kim", userName: "김하늘", auth: "member" };
const turn = (message, { input = {}, page = {}, away = false } = {}) => {
  const { context, deps } = worldOf(away ? "gradingAway" : "gradingChat");
  return { input: { message, history: [], ...input }, ctx: { user, academyId: "acad", school: { _id: "school" }, timeZone: "Asia/Seoul", now: new Date("2026-12-26T03:00:00Z"), pageContext: { ...context, ...page }, deps } };
};
const reply = (data, say = "") => `<<<GRADE>>>\n<<<JSON>>>\n${JSON.stringify(data)}\n<<<SAY>>>\n${say}\n<<<END>>>`;
const says = (...texts) => {
  const seen = [];
  return { seen, complete: async (req) => (seen.push(req), { text: texts[Math.min(seen.length, texts.length) - 1], usage: { totalTokens: 1 } }) };
};
const SCORES = {
  criteria: [{ name: "1번", max: 40 }, { name: "2번", max: 60 }],
  students: [{ name: "가온", scores: [40, 50], why: "", comment: "" }, { name: "나래", scores: [0, 60], why: "", comment: "" }],
  rank: true,
};
const GIVEN = "채점해 줘. 가온: 1번 맞고 2번 50점. 나래: 1번 틀림, 2번 60점. 다솜: 둘 다 안 냄";

test("답을 표지마다 읽는다", () => {
  expect(readGrades(reply(SCORES, "네"))).toEqual({ act: "grade", say: "네", data: SCORES });
  expect([readGrades("<<<PASS>>>").act, readGrades("그냥 쓴 글").act, readGrades("<<<GRADE>>>\n<<<JSON>>>\n{깨짐").data]).toEqual(["pass", "unread", null]);
});

test("총점·순위·바뀐 점수는 코드가 셈한다. 소수점 점수와 같은 등수도 맞다", () => {
  const first = gradeAnswer(SCORES, "두 명입니다.");
  expect(first).toContain("| 학생 | 1번(40) | 2번(60) | 총점(100) | 순위 |");
  expect(first).toContain("| 가온 | 40 | 50 | 90 | 1위 |");
  expect(hasGradeTable(first)).toBe(true);
  const again = gradeAnswer({ ...SCORES, students: [SCORES.students[0], { ...SCORES.students[1], scores: [32.5, 57.5] }] }, "", first);
  expect(again).toContain("- 나래: 1번 0 → 32.5, 2번 60 → 57.5, 총점 60 → 90, 순위 2위 → 1위");
  expect(again).not.toContain("- 가온:");
  expect(gradeAnswer(SCORES, "", first)).toContain("앞 채점에서 바뀐 점수는 없습니다.");
});

test("배점을 넘거나 빠진 점수는 되돌린다", async () => {
  expect(gradeIssue(SCORES)).toBe("");
  const over = { ...SCORES, students: [{ name: "가온", scores: [40, 66] }] };
  expect(gradeIssue(over)).toContain("0~60점");
  expect(gradeIssue({ ...SCORES, students: [{ name: "가온", scores: [40] }] })).toContain("항목 2개");
  const { complete, seen } = says(reply(over), reply(SCORES));
  const prepared = turn(GIVEN, { away: true });
  const grading = await findGrading({ prepared });
  expect(grading).toEqual({ given: true, earlier: "" });
  expect((await gradeNow({ prepared, grading, complete })).text).toContain("| 가온 | 40 | 50 | 90 | 1위 |");
  expect(seen[1].messages.at(-1).content).toContain("0~60점");
});

test("앞 답의 채점표를 다시 보라는 말은 그 채점을 준다. 문서를 부탁하면 맡지 않는다", async () => {
  const history = [{ role: "user", content: GIVEN }, { role: "assistant", content: gradeAnswer(SCORES) }];
  expect(await findGrading({ prepared: turn("나래 1번 다시 봐 줘", { away: true, input: { history } }) })).toMatchObject({ given: true, earlier: history[1].content });
  expect(await findGrading({ prepared: turn("이 결과로 가정통신문 써 줘", { away: true, input: { history } }) })).toBeNull();
});

test("보드의 응답은 이름을 말한 학생만, 다른 화면이면 하나뿐인 활동을 읽어 확인 카드를 낸다", async () => {
  const prepared = turn("가온이 보고서 채점해 줘", { away: true });
  const grading = await findGrading({ prepared });
  expect(grading.target.sheet).toContain("가온");
  expect(grading.target.sheet).not.toContain("나루");
  const student = grading.target.sheet.match(/- (.+?) · 응답/)[1];
  const { complete, seen } = says(reply({ grades: [{ student, question: 2, score: 9 }] }), reply({ grades: [{ student, question: 2, score: 4, comment: "까닭 두 가지를 모두 썼어요." }] }, "가온 학생을 채점했습니다."));
  const out = await gradeNow({ prepared, grading, complete });
  expect(seen[1].messages.at(-1).content).toContain("0~4점");
  expect(out.confirmation.skillId).toBe("grade_responses");
  expect(out.text).toContain("확정은 채점 화면에서");
  expect((await gradeNow({ prepared, grading, complete: says("<<<PASS>>>").complete })).why).toBe("pass");
});

test("아무도 말하지 않으면 채점이 남은 학생을 모두 읽는다", async () => {
  const { target } = await findGrading({ prepared: turn("채점해 줘") });
  expect(target.sheet.match(/· 응답 /g)).toHaveLength(5);
  expect(target.rest).toEqual([]);
  expect(target.sheet).toContain("학생회장이 12월 첫 주에"); // 한 문항만 긴 답은 끝까지 읽는다
});

test.each([
  ["물음", turn("채점을 다 한 학생이 몇 명이야?")],
  ["채점 기준", turn("채점 기준표 만들어 줘")],
  ["첨부", turn("채점해 줘", { input: { attachments: [{ key: "a" }] } })],
  ["다른 일의 앞 카드", turn("채점해 줘", { page: { openCard: { id: "c1", items: [{ toolName: "create_event", input: {} }] } } })],
  ["다른 언어", turn("Grade these")],
])("맡지 않는다: %s", async (_name, prepared) => {
  expect(await findGrading({ prepared })).toBeNull();
});
