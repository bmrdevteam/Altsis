/**
 * 할 일에 필요한 것을 사용자가 이미 준 턴의 되묻기를 한 번 돌려보낸다. 물음이 정말 필요하면 모델이 다시 부를 수 있다.
 * 2026-12-26 teacher 측정: 붙여 준 글 채점에 저장할 활동을, 메모로 쓰는 문장에 학생을, 셈이 틀린 품의에 맞는 금액을 묻고 끝났다.
 */
import { docKindOf } from "../../core/docSkeletons.js";
import { pointsIntoDoc } from "../../core/draftEdit.js";
import { givenSumsNote } from "../../core/givenSums.js";
import { priorSourcesOf } from "../../core/priorSources.js";
import { writesFromNotes } from "../../routing/rules/givenNotes.js";
import { asksToChange, asksToWrite } from "../../routing/rules/intent.js";

export const GRADE_HERE =
  "사용자가 채점할 글을 이번 말에 붙여 주었습니다. 학교 활동의 응답을 채점하는 일이 아니니 활동을 찾거나 되묻지 말고, 붙여 준 글을 말한 기준으로 답에서 바로 채점하세요. 글마다 항목별 점수·합계·까닭과 순위를 표로 쓰세요.";
export const GRADE_AGAIN =
  "사용자가 앞에서 붙여 준 글을 이 대화의 답에서 이미 채점했고, 이번 말은 그 채점을 새 기준으로 다시 하라는 말로 보입니다. 학교 활동을 찾거나 되묻지 말고, 앞에서 준 글과 이번에 바뀐 기준으로 모두 다시 채점해 표를 답에 쓰세요. 이름을 말한 보드 활동의 응답을 채점하는 일이면 activity에 그 이름을 넣어 다시 부르세요.";
const NOTES_HERE = "사용자가 준 메모만으로 쓸 수 있는 글입니다. 학생이나 수업을 되묻지 말고 메모에 있는 사실로 문장을 바로 답에 쓰세요. 저장할 곳은 글을 보인 뒤 한 줄로만 제안하세요.";

/** 지난 날에 잡힌 준비 일정을 어떻게 할지 되묻고 끝나, 날짜를 바꾸고 줄여 달라던 문서가 두 턴 내내 나오지 않았다(2026-12-28 teacher 23차 tc-doc-keep-values). */
const PLAN_HERE = "지난 날짜에 잡힌 준비 일정은 되묻지 말고, 오늘부터 행사 전날까지 급한 일부터 다시 나눠 사용자가 이번 말에 부탁한 대로 고친 문서를 바로 내세요. 일정을 어떻게 다시 나눴는지는 답에서 한 문장으로 알리세요.";

/** 드라이브의 계획 파일을 다 읽고도 「날짜가 지난 10월입니다. 어떤 날짜로 쓸까요?」만 묻고 안내문을 쓰지 않았다(2026-12-28 feat2 mt-letter). */
const FILE_READ = "read_materials";
const FROM_FILE = "사용자가 글을 쓰는 데 쓰라고 한 파일을 이미 읽었습니다. 되묻지 말고 파일의 날짜·장소·값 그대로 write_document로 글을 끝까지 쓰세요. 날짜가 지났거나 파일에 없어 정할 것이 있으면 답에서 한 문장으로 알리고 바꿀지 물으세요. 아직 파일의 글을 id로 읽지 않았거나 어느 파일인지 정말 갈리면 다시 물어도 됩니다.";
const wroteFromFile = (facts, said) => (facts.untrustedSources || []).includes(FILE_READ) && asksToWrite(said) && Boolean(docKindOf(said));

/** 고칠 문서가 열려 있고 부탁이 분명한데 「어떻게 바꿀까요?」·「줄이는 방법을 골라 주세요」만 묻고 두 턴을 잃었다(2026-12-28 chain1 ch-08b). */
const EDIT_HERE =
  "사용자가 앞서 만든 문서를 고쳐 달라고 했습니다. 고치는 방법을 되묻지 말고 가장 자연스러운 뜻으로 바로 고친 문서를 내세요(edit_document, 전체를 바꾸는 일이면 write_document). 「A만 표로 바꾸고 나머지는 그대로」에서 A가 이미 표면 열과 칸을 부탁한 대로 다듬으세요. 아직 모르는 값은 빈칸이나 「(추후 확인)」으로 두고, 어떻게 했는지 답에서 한 문장으로 알리세요. 문서가 아니라 보드·캘린더·활동에 할 일이거나, 잘못 고르면 되돌리기 어려운 것이면 다시 물어도 됩니다.";

/** 발표 끝에 다음 주에 할 조사의 자리를 만들어 달라는데 「어떻게 넣을까요?」만 묻고 끝났다(2026-12-28 chain1 ch-17c). */
const SOURCE_HERE =
  "사용자가 이 대화에서 만든 발표·시트·홈페이지 초안을 고쳐 달라고 했습니다. 방법을 되묻지 말고 가장 자연스러운 뜻으로 use_skill을 바로 부르세요(basis talk). 아직 없는 결과나 값은 빈칸으로 둔 자리를 만들게 하고, 그렇게 했다고 답에서 한 문장으로 알리세요. 그 초안이 아닌 다른 일이거나 잘못 고르면 되돌리기 어려운 것이면 다시 물어도 됩니다.";
const changesSource = (ctx, said) => Object.keys(priorSourcesOf(ctx.pageContext)).length > 0 && asksToChange(said);

/** 부탁한 문서를 내고도 「다음으로 무엇을 할까요?」 카드로 끝나, 답이 「아직 만들지 않았습니다」로 바뀌었다(2026-12-28 chain2 ch-15a·ch-20d). */
const DOC_DONE =
  "부탁한 문서는 이미 카드로 냈습니다. 다음에 할 일을 고르게 하는 카드는 내지 말고, 무엇을 만들었는지 한두 문장으로 답하고 끝내세요. 이번 말에서 부탁한 일이 남았으면 묻지 말고 그 일을 하고, 그 일에 꼭 필요한 값이 없을 때만 그 값을 물으세요.";
const NEXT = "다음으로";
const NEXT_JOB = "다음 할 일";
const MORE = "이어서";
/** slipTold: 이번 턴에 문서 카드가 나갔다(writeDocument.tool.js). */
const asksNextJob = (facts, question) => Boolean(facts.slipTold) && [NEXT, NEXT_JOB, MORE].some((word) => String(question || "").includes(word));

/** @param {string} question ask_user가 물으려는 말 */
export const givenAskFirst = (ctx = {}, question = "") => {
  const facts = ctx.turnFacts;
  if (!facts || facts.givenAsked) return null;
  const said = ctx.userMessage ?? ctx.message ?? "";
  const note = (asksNextJob(facts, question) && DOC_DONE) || (facts.planDaysAsked && PLAN_HERE) || (facts.gradeHere && (facts.gradeHere === GRADE_AGAIN ? GRADE_AGAIN : GRADE_HERE)) || givenSumsNote(said) || (writesFromNotes(said) && NOTES_HERE) || (wroteFromFile(facts, said) && FROM_FILE) || (!facts.docNow && pointsIntoDoc(said, ctx.priorDoc) && EDIT_HERE) || (changesSource(ctx, said) && SOURCE_HERE);
  if (!note) return null;
  facts.givenAsked = true;
  return { summary: note, error: note };
};
