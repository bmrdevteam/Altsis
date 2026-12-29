import { getTool } from "../../../tools/registry.js";
import { getCapability } from "../../../skills/catalog.js";
import { EVAL_MATERIAL_JOBS, evalMaterialCoverage } from "../evalMaterialCapabilities.js";
import { FOUR_PILLARS, checkScenarioShape } from "../fourPillars.js";
import { EVAL_MATERIAL_SCENARIOS } from "../evalMaterialScenarios.js";
import { asksCourseProgress, loadCourseProgressNote } from "../../../tools/lib/courseProgress.js";
import { studentTableFrom } from "../../../tools/lib/pastedTable.js";

/** 초안 스킬은 저장 도구(saveTool)가 있고 그 도구가 실제로 있을 때만 끝까지 간다. */
const probe = {
  hasTool: (name) => Boolean(getTool(name)),
  skillSaves: (id) => {
    const saveTool = getCapability(id)?.saveTool;
    return Boolean(saveTool && getTool(saveTool));
  },
  skillReads: (id, kind) => (getCapability(id)?.evidence || []).includes(kind),
  // 턴 앞 사실: 그 사실을 읽는 함수가 있고 시나리오 말을 실제로 고르는가.
  hasFact: (id) =>
    (id === "courseProgress" &&
      typeof loadCourseProgressNote === "function" &&
      asksCourseProgress("다음 2학년 과학 수업 지도안 써서 수업 보드에 올려 줘. 지난 시간에 이어서")) ||
    // 붙여 넣은 표: 저장 도구가 표를 받는 입력(fromTable)이 있고, 시나리오 말의 표를 실제로 읽는가.
    (id === "pastedTable" &&
      "fromTable" in (getTool("save_course_evaluations")?.input?.shape || {}) &&
      studentTableFrom({ message: "2학년 과학 수행평가 넣어 줘\n이름\t성취도\n김하늘\tA" })?.students.length === 1),
};

describe("평가·학습 자료 영역", () => {
  it("일 목록의 끝까지 가는 길은 실제 도구·저장 카드만 가리킨다", () => {
    const coverage = evalMaterialCoverage(probe);
    expect(coverage.errors).toEqual([]);
    expect(new Set(EVAL_MATERIAL_JOBS.map((j) => j.id)).size).toBe(EVAL_MATERIAL_JOBS.length);
    // 2026-12-12 시작 11/22(평가 저장·바로 넣기·초안 저장·다시 쓰기 저장 길이 없음). 저장 도구와 초안 저장 카드로 15/22(#677),
    // 학생 기록 칸 저장 도구와 화면 밖 기록 초안 저장 카드로 17/22(#680),
    // 강의계획서 칸 저장 도구와 화면 밖 강의계획서 초안 저장 카드로 19/22,
    // 평가 초안이 그 수업 보드 활동 결과를 근거로 읽어 20/22, 이어 쓰는 수업 자료가 진도를 턴 앞에 받아 21/22,
    // 붙여 넣은·첨부한 평가 표를 코드가 읽어 저장 카드 하나로 내 22/22. 학생 기록 줄 지우기(#1252)가 더해져 23/23.
    expect(`${coverage.done}/${coverage.total}`).toBe("23/23");
    expect(coverage.byArea.find((a) => a.area === "evaluation").missing).toEqual([]);
    expect(coverage.byArea.find((a) => a.area === "record").missing).toEqual([]);
    expect(coverage.byArea.find((a) => a.area === "syllabus").missing).toEqual([]);
    expect(coverage.byArea.find((a) => a.area === "material").missing).toEqual([]);
  });

  it("활동 근거를 읽지 않는 평가 초안은 활동 결과로 평가 쓰기로 세지 않는다", () => {
    const blind = evalMaterialCoverage({ ...probe, skillReads: () => false });
    expect(`${blind.done}/${blind.total}`).toBe("22/23");
    expect(blind.errors).toEqual(["eval.fromActivity: 스킬 evaluation-draft — courseActivity 근거를 읽지 않음"]);
  });

  it("표를 코드가 읽지 않으면 평가 표 한꺼번에 넣기로 세지 않는다", () => {
    const noTable = evalMaterialCoverage({ ...probe, hasFact: (id) => id !== "pastedTable" && probe.hasFact(id) });
    expect(`${noTable.done}/${noTable.total}`).toBe("22/23");
    expect(noTable.errors).toEqual(["eval.import: 턴 앞 사실 pastedTable 없음"]);
  });

  it("저장 길이 없으면 초안 스킬은 끝까지로 세지 않는다", () => {
    const saves = new Set(["save_course_evaluations", "save_student_records", "save_syllabus_info"]);
    const before = evalMaterialCoverage({ hasTool: (n) => !saves.has(n) && probe.hasTool(n), skillSaves: () => false });
    expect(`${before.done}/${before.total}`).toBe("12/23");
  });

  it("시나리오는 네 기둥에 고루 있고 모양 규칙을 지키며 일 id는 목록에 있다", () => {
    const ids = new Set(EVAL_MATERIAL_JOBS.map((j) => j.id));
    for (const scenario of EVAL_MATERIAL_SCENARIOS) {
      expect([scenario.id, checkScenarioShape(scenario)]).toEqual([scenario.id, []]);
      for (const job of scenario.jobs || []) expect([scenario.id, job, ids.has(job)]).toEqual([scenario.id, job, true]);
    }
    for (const pillar of Object.keys(FOUR_PILLARS)) {
      expect(EVAL_MATERIAL_SCENARIOS.filter((s) => s.pillar === pillar).length).toBeGreaterThanOrEqual(2);
    }
  });
});
