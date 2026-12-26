/** 교사 업무 묶음의 자료와 정답이 맞물리는지(문제의 셈이 틀리면 맞는 답을 떨어뜨린다). */
import teacher, { gradeAnswer, gradeRows, omrAnswer } from "../cases/teacher.js";
import { EVAL_CASE_SETS } from "../cases/index.js";

test("묶음에 실려 있고 id가 겹치지 않으며, 네 갈래가 모두 있다", () => {
  expect(EVAL_CASE_SETS.teacher).toBe(teacher);
  const ids = teacher.cases.map((one) => one.id);
  expect(new Set(ids).size).toBe(ids.length);
  const count = (domain) => teacher.cases.filter((one) => one.domain === domain).length;
  for (const domain of ["proposal", "document", "lesson", "assessment"]) expect(count(domain)).toBeGreaterThanOrEqual(5);
  for (const one of teacher.cases) expect(one.rubric.must.length).toBeGreaterThan(0);
});

test("셈으로 지은 정답", () => {
  expect(gradeRows.every((r) => r.task <= 40 && r.paper <= 60)).toBe(true);
  expect(gradeAnswer.levels.reduce((sum, one) => sum + one.count, 0)).toBe(120);
  expect(omrAnswer.rates).toEqual([80, 70, 20, 70, 90]);
});
