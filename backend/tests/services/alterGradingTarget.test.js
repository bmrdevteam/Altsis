import { GRADE_WHERE, resolveGradingContext, resolveGradingRows } from "../../src/alter/tools/lib/gradingTarget.js";
import { registerDispatchContext } from "../../src/alter/skills/dispatch.js";
import useSkill from "../../src/alter/tools/defs/useSkill.tool.js";

const grading = {
  formId: "f1",
  formTitle: "프로젝트 쿼터 보고서",
  rows: [
    { rowId: "r1", name: "엄다은", finalized: false, empty: true },
    { rowId: "r2", name: "김민준", finalized: false, empty: false },
    { rowId: "r3", name: "이서현", finalized: true, empty: false },
    { rowId: "r4", name: "박현서", finalized: false, empty: true },
  ],
};

describe("에이전트 채점 대상 고르기 (2026-12-11: '엄다은 학생 채점'을 거절)", () => {
  test("말한 학생의 응답을 고른다", () => {
    expect(resolveGradingRows(grading, "엄다은 학생 채점")).toEqual({ rowIds: ["r1"], names: ["엄다은"] });
    expect(resolveGradingRows(grading, "엄 다은, 김민준 채점해 줘").rowIds).toEqual(["r1", "r2"]);
  });

  test("이름이 없으면 미채점 응답, '전체'면 확정 안 된 응답 모두", () => {
    expect(resolveGradingRows(grading, "채점해 줘").rowIds).toEqual(["r1", "r4"]);
    expect(resolveGradingRows(grading, "전체 다시 채점").rowIds).toEqual(["r1", "r2", "r4"]);
  });

  test("확정된 학생은 다시 채점하지 않는다", () => {
    expect(resolveGradingRows(grading, "이서현 채점").error).toContain("이미 확정");
  });

  test("채점 화면이 아니면 어디서 하는지 안내한다(거절하지 않고 길을 알려 준다)", async () => {
    registerDispatchContext("assessment-grade", resolveGradingContext); // 부팅(routes/index.js)과 같은 등록
    const out = await useSkill.handler(
      { skillGate: { actor: { role: "teacher" } }, userMessage: "엄다은 학생 채점", pageContext: { pageType: "calendar" } },
      { skillId: "assessment-grade", request: "엄다은 학생 채점" }
    );
    expect(out.summary).toBe(GRADE_WHERE);
  });
});
