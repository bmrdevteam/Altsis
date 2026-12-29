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

test("점수를 문장으로 이어 적은 말도 자료를 준 것이다. 활동 이름이나 배점만 말한 것은 아니다(tc-score-cap)", () => {
  expect(givesInline("중3 사회 형성평가 답안을 채점해 줘. 배점은 1번 15점, 2번 15점이야. 가온: 1번 맞고 2번은 12점. 나래: 1번 틀리고 2번은 9점.")).toBe(true);
  expect(givesInline("학생 둘 채점해 줘. 가람: 1~4번 모두 맞음, 5번 (1) 25 (2) 22.5. 나리: 3번 틀림, 5번 (1) 18.75 (2) 20. 총점을 표로 보여 줘.")).toBe(true);
  for (const said of ["광합성 퀴즈 채점해 줘. 5번은 30점 만점이야.", "쪽지시험 채점해 줘", "가온이 5번을 25점으로 바꿔 줘. 나래 3번을 20점으로 바꿔 줘."]) expect([said, givesInline(said)]).toEqual([said, false]);
});

test("학생마다 답을 한 줄에 이어 적은 채점 부탁은 보드 활동을 찾게 하지 않는다(tc-tables-in-answer)", () => {
  const ask = "학생 네 명을 채점해 줘. 가람: ③, ①, 양반이 늘었다. 나래: ③, ②, 양반이 늘었다. 다온: ①, ①, (빈칸). 채팅 답에 표로 보여 줘.";
  expect(givesInline(ask)).toBe(false);
  expect(requiredReads({ message: ask, toolNames: ["grade_responses"] })).toEqual([]);
  expect(requiredReads({ message: "퀴즈 채점해 줘. 기한: 금요일. 대상: 2학년.", toolNames: ["grade_responses"] })).toHaveLength(1);
});
