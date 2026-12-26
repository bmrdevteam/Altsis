/**
 * 할 일에 필요한 것을 사용자가 이미 준 턴의 되묻기를 한 번 돌려보낸다. 물음이 정말 필요하면 모델이 다시 부를 수 있다.
 * 2026-12-26 teacher 측정: 붙여 준 글 채점에 저장할 활동을, 메모로 쓰는 문장에 학생을, 셈이 틀린 품의에 맞는 금액을 묻고 끝났다.
 */
import { givenSumsNote } from "../../core/givenSums.js";
import { writesFromNotes } from "../../routing/rules/givenNotes.js";

export const GRADE_HERE =
  "사용자가 채점할 글을 이번 말에 붙여 주었습니다. 학교 활동의 응답을 채점하는 일이 아니니 활동을 찾거나 되묻지 말고, 붙여 준 글을 말한 기준으로 답에서 바로 채점하세요. 글마다 항목별 점수·합계·까닭과 순위를 표로 쓰세요.";
const NOTES_HERE = "사용자가 준 메모만으로 쓸 수 있는 글입니다. 학생이나 수업을 되묻지 말고 메모에 있는 사실로 문장을 바로 답에 쓰세요. 저장할 곳은 글을 보인 뒤 한 줄로만 제안하세요.";

export const givenAskFirst = (ctx = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.givenAsked) return null;
  const said = ctx.userMessage ?? ctx.message ?? "";
  const note = (facts.gradeHere && GRADE_HERE) || givenSumsNote(said) || (writesFromNotes(said) && NOTES_HERE);
  if (!note) return null;
  facts.givenAsked = true;
  return { summary: note, error: note };
};
