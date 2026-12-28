/**
 * 할 일에 필요한 것을 사용자가 이미 준 턴의 되묻기를 한 번 돌려보낸다. 물음이 정말 필요하면 모델이 다시 부를 수 있다.
 * 2026-12-26 teacher 측정: 붙여 준 글 채점에 저장할 활동을, 메모로 쓰는 문장에 학생을, 셈이 틀린 품의에 맞는 금액을 묻고 끝났다.
 */
import { givenSumsNote } from "../../core/givenSums.js";
import { writesFromNotes } from "../../routing/rules/givenNotes.js";

export const GRADE_HERE =
  "사용자가 채점할 글을 이번 말에 붙여 주었습니다. 학교 활동의 응답을 채점하는 일이 아니니 활동을 찾거나 되묻지 말고, 붙여 준 글을 말한 기준으로 답에서 바로 채점하세요. 글마다 항목별 점수·합계·까닭과 순위를 표로 쓰세요.";
const NOTES_HERE = "사용자가 준 메모만으로 쓸 수 있는 글입니다. 학생이나 수업을 되묻지 말고 메모에 있는 사실로 문장을 바로 답에 쓰세요. 저장할 곳은 글을 보인 뒤 한 줄로만 제안하세요.";

/** 지난 날에 잡힌 준비 일정을 어떻게 할지 되묻고 끝나, 날짜를 바꾸고 줄여 달라던 문서가 두 턴 내내 나오지 않았다(2026-12-28 teacher 23차 tc-doc-keep-values). */
const PLAN_HERE = "지난 날짜에 잡힌 준비 일정은 되묻지 말고, 오늘부터 행사 전날까지 급한 일부터 다시 나눠 사용자가 이번 말에 부탁한 대로 고친 문서를 바로 내세요. 일정을 어떻게 다시 나눴는지는 답에서 한 문장으로 알리세요.";

export const givenAskFirst = (ctx = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.givenAsked) return null;
  const said = ctx.userMessage ?? ctx.message ?? "";
  const note = (facts.planDaysAsked && PLAN_HERE) || (facts.gradeHere && GRADE_HERE) || givenSumsNote(said) || (writesFromNotes(said) && NOTES_HERE);
  if (!note) return null;
  facts.givenAsked = true;
  return { summary: note, error: note };
};
