import teacher from "../../eval/live/cases/teacher.js";
import { requiredReads } from "../../agent/requiredReads.js";
import { givesInline } from "../rules/givenNotes.js";

const said = (id) => { const one = teacher.cases.find((c) => c.id === id); return one.message || one.turns[0]; };

test("붙여 준 점수표·학생 글이면 학교 활동을 먼저 읽게 하지 않는다", () => {
  for (const id of ["tc-item-analysis", "tc-grade-essays", "tc-card-fix"]) expect([id, givesInline(said(id))]).toEqual([id, true]);
  expect(requiredReads({ message: said("tc-item-analysis"), toolNames: ["read_form_responses", "grade_responses"] })).toEqual([]);
  expect(requiredReads({ message: said("tc-grade-essays"), toolNames: ["read_form_responses", "grade_responses"] })).toEqual([]);
});

test("시킬 일을 줄마다 적은 말과 짧은 말은 자료가 아니다", () => {
  expect(givesInline("1) 2학년 과학 보드에 광합성 퀴즈 활동을 만들어 줘\n2) 금요일까지 풀라고 보드에 공지 올려 줘\n3) 금요일 오후 3시에 채점 일정 등록해 줘")).toBe(false);
  expect(givesInline("쪽지시험 결과 정리해 줘")).toBe(false);
  expect(requiredReads({ message: "광합성 퀴즈 채점 도와줘", toolNames: ["grade_responses"] })).toHaveLength(1);
});
