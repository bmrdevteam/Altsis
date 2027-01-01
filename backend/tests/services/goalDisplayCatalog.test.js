/**
 * 목표 표시 카탈로그·고치는 규칙(#1159 P1): 학교 관리 「목표」 탭(GoalForm.tsx)에서 누른 것과 같은 값이 나와야 한다.
 * 화면 동작을 바꾸면 이 시험과 services/goalDisplayCatalog.js를 같이 바꾼다.
 */
import { mergeGoalDisplay } from "../../src/constants/defaultGoalDisplay.js";
import { goalSections, readItemPref, setItemEnabled, setItemTarget, setSection, syncItemOrder } from "../../src/services/goalDisplayCatalog.js";

const OPTIONS = {
  formArchive: [
    { label: "출결", authStudent: "view", dataType: "array" },
    { label: "봉사", authStudent: "edit", dataType: "object" },
    { label: "상담(교사만)", authStudent: "undefined", dataType: "array" },
  ],
  evaluationLabels: ["세특"],
  boardForms: [{ formId: "f1", title: "노트북 대여" }],
};

describe("goalDisplayCatalog", () => {
  test("섹션 순서와 항목 id가 화면 카탈로그와 같다", () => {
    expect(goalSections("student", OPTIONS).map((s) => s.key)).toEqual(["enrolled", "archive", "board"]);
    expect(goalSections("teacher", OPTIONS).map((s) => s.key)).toEqual(["enrolled", "created", "mentoring", "archive", "board"]);
    const student = goalSections("student", OPTIONS);
    expect(student[0].items.map((i) => i.id)).toEqual(["enrolled:수강 과목", "enrolled:총 학점", "enrolled:최대", "enrolled:최소", "enrolled:주간 수업 시수", "enrolled:eval:세특"]);
    // 학생이 쓰지 않는 기록 양식은 빠지고, object형 기록은 목표 숫자를 받지 않는다.
    expect(student[1].items).toEqual([
      { id: "archive:출결", label: "출결", allowTarget: true },
      { id: "archive:봉사", label: "봉사", allowTarget: false },
    ]);
    expect(student[2].items.map((i) => i.id)).toEqual(["board:전체 할 일", "board:form:f1"]);
  });

  test("섹션 끄기는 항목마다 꺼짐을 적고, 켜기는 목표 숫자가 없는 항목을 기본(켜짐)으로 되돌린다", () => {
    const sections = goalSections("student", OPTIONS);
    const base = mergeGoalDisplay({ student: { items: { "archive:출결": { enabled: true, target: 30 } } } }).student;
    const off = setSection(base, sections, "archive", false);
    expect(off.archive).toBe(false);
    expect(off.items["archive:출결"]).toEqual({ enabled: false, target: 30 });
    expect(off.items["archive:봉사"]).toEqual({ enabled: false, target: null });
    expect(off.itemOrder).not.toContain("archive:출결");
    const on = setSection(off, sections, "archive", true);
    expect(on.items["archive:출결"]).toEqual({ enabled: true, target: 30 });
    expect(on.items).not.toHaveProperty("archive:봉사");
    expect(on.itemOrder).toContain("archive:봉사");
    // 꺼 두었다 다시 켠 기록은 맨 뒤에 흩어지지 않고 기록끼리 모인다(화면의 goalItemOrder.ts와 같다)
    const one = setItemEnabled(setItemEnabled(on, sections, "archive", "archive:출결", false), sections, "archive", "archive:출결", true);
    const order = one.itemOrder.filter((id) => id.startsWith("archive:")).map((id) => one.itemOrder.indexOf(id));
    expect(order[1] - order[0]).toBe(1);
  });

  test("항목 하나를 켜면 섹션이 켜지고, 섹션 마지막 항목을 끄면 섹션이 꺼진다", () => {
    const sections = goalSections("student", OPTIONS);
    const off = setSection(mergeGoalDisplay({}).student, sections, "board", false);
    const one = setItemEnabled(off, sections, "board", "board:form:f1", true);
    expect(one.board).toBe(true);
    expect(one.itemOrder).toContain("board:form:f1");
    expect(one.itemOrder).not.toContain("board:전체 할 일");
    const none = setItemEnabled(one, sections, "board", "board:form:f1", false);
    expect(none.board).toBe(false);
  });

  test("목표 숫자: 0이면 목표 없음, 켜짐 여부는 그대로, 저장된 순서는 지키고 새로 켠 것은 뒤에", () => {
    const student = mergeGoalDisplay({}).student;
    expect(readItemPref(setItemTarget(student, "enrolled:총 학점", 20).items["enrolled:총 학점"])).toEqual({ enabled: true, target: 20 });
    expect(setItemTarget(student, "enrolled:총 학점", 0).items["enrolled:총 학점"]).toEqual({ enabled: true, target: null });
    expect(syncItemOrder(["b", "x", "a"], ["a", "b", "c"])).toEqual(["b", "a", "c"]);
  });
});
