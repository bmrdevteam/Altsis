/**
 * 할 일에 필요한 것을 사용자가 이미 준 턴의 되묻기를 한 번 돌려보낸다. 물음이 정말 필요하면 모델이 다시 부를 수 있다.
 * 2026-12-26 teacher 측정: 붙여 준 글 채점에 저장할 활동을, 메모로 쓰는 문장에 학생을, 셈이 틀린 품의에 맞는 금액을 묻고 끝났다.
 */
import { docKindOf } from "../../core/docSkeletons.js";
import { givenSumsNote } from "../../core/givenSums.js";
import { writesFromNotes } from "../../routing/rules/givenNotes.js";
import { asksToWrite } from "../../routing/rules/intent.js";

export const GRADE_HERE =
  "사용자가 채점할 글을 이번 말에 붙여 주었습니다. 학교 활동의 응답을 채점하는 일이 아니니 활동을 찾거나 되묻지 말고, 붙여 준 글을 말한 기준으로 답에서 바로 채점하세요. 글마다 항목별 점수·합계·까닭과 순위를 표로 쓰세요.";
const NOTES_HERE = "사용자가 준 메모만으로 쓸 수 있는 글입니다. 학생이나 수업을 되묻지 말고 메모에 있는 사실로 문장을 바로 답에 쓰세요. 저장할 곳은 글을 보인 뒤 한 줄로만 제안하세요.";

/** 지난 날에 잡힌 준비 일정을 어떻게 할지 되묻고 끝나, 날짜를 바꾸고 줄여 달라던 문서가 두 턴 내내 나오지 않았다(2026-12-28 teacher 23차 tc-doc-keep-values). */
const PLAN_HERE = "지난 날짜에 잡힌 준비 일정은 되묻지 말고, 오늘부터 행사 전날까지 급한 일부터 다시 나눠 사용자가 이번 말에 부탁한 대로 고친 문서를 바로 내세요. 일정을 어떻게 다시 나눴는지는 답에서 한 문장으로 알리세요.";

/** 드라이브의 계획 파일을 다 읽고도 「날짜가 지난 10월입니다. 어떤 날짜로 쓸까요?」만 묻고 안내문을 쓰지 않았다(2026-12-28 feat2 mt-letter). */
const FILE_READ = "read_materials";
const FROM_FILE = "사용자가 글을 쓰는 데 쓰라고 한 파일을 이미 읽었습니다. 되묻지 말고 파일의 날짜·장소·값 그대로 write_document로 글을 끝까지 쓰세요. 날짜가 지났거나 파일에 없어 정할 것이 있으면 답에서 한 문장으로 알리고 바꿀지 물으세요. 아직 파일의 글을 id로 읽지 않았거나 어느 파일인지 정말 갈리면 다시 물어도 됩니다.";
const wroteFromFile = (facts, said) => (facts.untrustedSources || []).includes(FILE_READ) && asksToWrite(said) && Boolean(docKindOf(said));

export const givenAskFirst = (ctx = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.givenAsked) return null;
  const said = ctx.userMessage ?? ctx.message ?? "";
  const note = (facts.planDaysAsked && PLAN_HERE) || (facts.gradeHere && GRADE_HERE) || givenSumsNote(said) || (writesFromNotes(said) && NOTES_HERE) || (wroteFromFile(facts, said) && FROM_FILE);
  if (!note) return null;
  facts.givenAsked = true;
  return { summary: note, error: note };
};
