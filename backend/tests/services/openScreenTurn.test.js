/** 화면이 따로 있는 일은 되묻지 않고 그 화면을 열어 스킬이 잇는다(routes/alterTurnSkill.js openScreenTurn). */
import { codeOnlyTurn } from "../../src/routes/alterTurnSkill.js";
import { screenSkillFor } from "../../src/alter/routing/screenSkill.js";

const teacher = { role: "teacher", permissionSyllabusV2: true };
const turn = (message, extra = {}) => codeOnlyTurn({ skill: "chat", runAs: "chat", message, pageContext: { pageType: "calendar" }, registration: teacher, ...extra });

describe("수업 개설을 시키는 말", () => {
  test.each(["수업 개설", "수업 개설해 줘", "새 수업 하나 개설해 줘", "수업을 개설하려고 해요", "새 강좌 열어 줘"])("「%s」은 화면을 열고 어떤 수업인지 적게 한다", (message) => {
    const out = turn(message);
    expect(out.open).toEqual({ path: "/courses/design", pageType: "syllabus-edit", skill: "syllabus-draft", ask: "" });
    expect(out.ask).toBeUndefined();
    expect(out.tokenUsage).toBeNull();
    expect(out.links).toEqual([{ kind: "page", title: "수업 개설 화면 열기", path: "/courses/design" }]);
  });

  test("내용이 있으면 그 말을 들고 간다", () => {
    const out = turn("AI 탐구 수업 개설해 줘. 2학년 대상이야");
    expect(out.open.ask).toBe("AI 탐구 수업 개설해 줘. 2학년 대상이야");
    expect(out.links[0].ask).toBe(out.open.ask);
  });

  test("에이전트를 고른 대화도 연다. 값을 다 적어 준 말은 에이전트가 확인 카드로 끝낸다", () => {
    const agent = { skill: "agent", runAs: "agent" };
    expect(turn("수업 개설해 줘", agent).open.path).toBe("/courses/design");
    expect(turn("과학 탐구 수업 개설해 줘. 월 3교시, 수 4교시, 정원 20명", agent)).toBeNull();
    expect(turn("수업 개설해 줘", { ...agent, customSkillId: "a".repeat(24) })).toBeNull();
    expect(turn("수업 개설해 줘", { ...agent, chipSkill: "school" })).toBeNull();
  });

  test("개설 권한이 있는 학생은 화면만 연다. 쓸 수 없는 스킬을 켜거나 채워 준다고 말하지 않는다", () => {
    const out = turn("AI 탐구 수업 개설해 줘", { registration: { role: "student", permissionSyllabusV2: true } });
    expect(out.open).toMatchObject({ path: "/courses/design", skill: "", ask: "" });
    expect([out.text, out.links[0].ask]).toEqual(["수업 개설 화면을 열었습니다. 칸을 채우고 저장해 주세요.", undefined]);
  });

  test("권한이 없으면 화면을 열지 않고 누구에게 무엇을 부탁할지 알린다", () => {
    const out = turn("수업 개설", { registration: { role: "teacher", permissionSyllabusV2: false } });
    expect(out.open).toBeUndefined();
    expect(out.links).toEqual([]);
    expect(out.text).toContain("학교 관리자");
  });

  test("이미 그 화면이거나, 파일을 붙였거나, 학기 등록이 없으면 하던 대로 둔다", () => {
    expect(turn("수업 개설", { pageContext: { pageType: "syllabus-edit" } })?.open).toBeUndefined();
    expect(turn("수업 개설", { pageContext: { pageType: "calendar", attachments: [{ key: "a" }] } })?.open).toBeUndefined();
    expect(turn("수업 개설", { registration: null })?.open).toBeUndefined();
  });

  test.each(["수업 개설은 어떻게 하나요?", "수업 개설 승인해 줘", "내가 개설한 수업 보여 줘", "동아리 수업 개설 안내문 써 줘", "과학 수업 열어 줘", "새 수업 자료 만들어 줘", "수업 개설하고 학생들에게 안내문 보내 줘", "수업 개설 권한 열어 줘", "수업 개설 취소해 줘"])(
    "「%s」은 다른 일이다",
    (message) => expect(screenSkillFor({ message })).toBeNull()
  );
});
