/**
 * 이번 턴 안내(turnNotes)의 순서 있는 목록(#875).
 * 노트마다 { id, when, applies?, text }:
 * - id: 기록에 남는 이름(사용자 글 없음)
 * - data: 남이 쓴 글이 든 자료면 true. 시스템 프롬프트에 넣지 않고 이번 말 앞 자료로 싣는다.
 * - when: 붙는 조건을 사람이 읽는 말로
 * - applies(turn): 먼저 보는 조건. 없으면 늘 text를 부른다.
 * - text(turn): 붙일 문구. ""이면 붙지 않는다.
 * 순서가 곧 프롬프트 안 순서다. 옮기기 전 runAlterAgent.js의 배열과 같은 순서·같은 문구다.
 *
 * turn: { message, input, ctx, skillGate, mode, runnable, reachable?, deps, externalTools, pastedTable,
 *         priorDoc, turnDocNote, now, dateEventsNote, senderNote, progressNote, boardAddressNote, aiUsageNote, otherSchoolNote, moveBoardsNote, screenNote, toolNotes, toolData, nextAskNote }
 */
import { headTagNote } from "../../core/headTag.js";
import { tripSumsNote } from "../../core/askedCounts.js";
import { docCountLine } from "../../core/charCount.js";
import { docSlipsNote, peopleSumNote } from "../../routing/rules/peopleSums.js";
import { perWhomNote } from "../../routing/rules/perWhom.js";
import { tableSidesNote } from "../../routing/rules/tableSides.js";
import { DECIDE_FOR_ME_NOTE, decidesForMe } from "../../core/decideForMe.js";
import { lessonBundleNote } from "../../routing/rules/lessonSpan.js";
import { notForNote } from "../../routing/rules/notFor.js";
import { STUDENT_GUIDELINE } from "../../core/studentMode.js";
import { boundaryNote } from "../../core/boundaries.js";
import { adviceNote, generalHowToNote, givenMaterialNote } from "../../core/adviceContract.js";
import { worksOnGiven } from "../../core/givenMaterial.js";
import { givenYearsNote, wrongWeekdayNote } from "../../core/givenYears.js";
import { choiceRoundsNote } from "../../core/choiceRounds.js";
import { nextWeekSameNote } from "../../core/nextWeekSame.js";
import { shiftsPasted, yearShiftNote } from "../../core/yearShift.js";
import { schoolYearNote, scoreBandsNote, scoreCapNote, scoreScaleNote } from "../../core/gradeFacts.js";
import { EARLIER_NOTES, NOTE_ENDING, noteActionLines, noteFill } from "../../core/noteActions.js";
import { sentencesAsked, spokenNote } from "../../core/docLength.js";
import { filledNote, linesNote, receiverNote, stepsNote } from "../../core/editCare.js";
import { paperNote, testItemsNote } from "../../core/testItems.js";
import { charCountNote, feedbackNote, longerNote, personalLetterNote, pointsNote, rubricNote } from "../../core/answerCare.js";
import { earlierNotes, givesNotes } from "../../routing/rules/givenNotes.js";
import { GRADE_HERE, gradesGiven } from "../../tools/lib/givenAskGuard.js";
import { FROM_RECORD_NOTE, writesFromRecord } from "../../routing/rules/fromRecord.js";
import { otherSchoolReaderNote } from "../../routing/rules/forOtherSchool.js";
import { weekdaySpanNote } from "../../core/weekdaySpan.js";
import { sharedTimesNote } from "../../core/sharedTimes.js";
import { turnGapsNote } from "../../core/turnGaps.js";
import { givenSumsNote } from "../../core/givenSums.js";
import { paidHoursNote } from "../../core/paidHours.js";
import { relativeDatesNote } from "../../core/koDates.js";
import { pastedInstructionNote } from "../../core/pastedInstructions.js";
import { listReferentNote } from "../../core/listReferent.js";
import { priorFormNote } from "../../tools/lib/priorFormDraft.js";
import { evaluationTermNote } from "../../tools/lib/schoolVocabulary.js";
import { seasonPeriodNote } from "../../tools/lib/seasonFacts.js";
import { schoolInfoNote } from "../../tools/lib/schoolFacts.js";
import { SHEET_NOTE, sheetBlock } from "../../tools/lib/schoolSheet.js";
import { pastedTableNote } from "../../tools/lib/pastedTable.js";
import { formResponseScreenNote } from "../../tools/lib/formResponseDraftTarget.js";
import { externalCatalogNote } from "../../tools/lib/externalToolCatalog.js";
import { settingCandidateNote } from "../../tools/lib/settingsCandidates.js";
import { asksToChange, asksToWrite } from "../../routing/rules/intent.js";
import { workFlowNote, workSkillsHere } from "../../skills/work/index.js";
import { PAST_SEASON_GUIDELINE, SCHOOL_PLACE_GUIDELINE, docFileNote, editNote, languageNote, selfInDocNote } from "./local.js";
import { openTableNote } from "../../core/openTable.js";
import { openTextNote } from "../../core/openText.js";
import { driveSaveNote } from "../../core/driveSave.js";
import { TABLE_ONLY, asksTableOnly } from "../../core/tableAsk.js";
import { reportBudgetNote } from "../../core/reportBudget.js";
import { openCardOf } from "../../core/openCard.js";
import { asksNewDoc, mayEditDoc, priorDocFromHistory } from "../../core/draftEdit.js";
import { WEB_APP_NOW } from "../../core/webApp.js";
import { requiredReads, requiredReadsNote } from "../requiredReads.js";
import { saidText } from "../historyText.js";
import { sourceNote } from "../../skills/sourceDrafts.js";
import { openDesignNote } from "../../tools/lib/openDesign.js";
import { restyleNote } from "../../tools/lib/openDocument.js";

const isStudent = (t) => t.skillGate?.actor?.student === true;
/** 문서를 쓰거나 앞 문서를 고치는 턴인가. 「신청 방법만 1, 2, 3 단계로」·「우리 학교 이름은 빼고」는 방법이나 학교 정보를 묻는 말이 아니다. */
const writesDoc = (t) => Boolean(t.turnDocNote) || mayEditDoc(t.message, t.priorDoc);
const hasTool = (t, name) => t.runnable.some((tool) => tool.name === name);

/** @type {{ id: string, when: string, data?: boolean, applies?: (turn: object) => boolean, text: (turn: object) => string }[]} */
/** 방법을 되묻고 두 턴을 잃었다(2026-12-28 zero5 ch-08b, zero4 ch-21c). 되돌림(givenAskGuard)은 글로 되묻는 것을 막지 못한다. */
const EDIT_NOW =
  "앞서 만든 문서를 고쳐 달라는 말이면 방법을 고르게 하지 말고 가장 자연스러운 뜻으로 이번 턴에 바로 고친 문서를 내고, 어떻게 했는지 한 문장으로 알리세요. 「세 줄로 줄여 줘」는 그 부분 전체를 세 줄로 줄이라는 말입니다. 모르는 값의 칸도 만들어 비워 두거나 「(추후 확인)」으로 둡니다.";

/** 「7회차는 '학교 마스코트 뜨기'로 바꾸고 나머지는 손대지 마」에 제목만 바뀌고 그 회차 활동은 옛 작품 그대로였다(2026-12-29 ch-18b, 여섯 판 모두 1점 아래). */
const RENAME_FITS =
  "한 줄(회차·항목)의 이름이나 주제를 바꾸라는 말이면 그 줄에 딸린 활동·준비물·설명도 새 이름에 맞게 함께 고칩니다. 「나머지는 그대로」는 다른 줄을 두라는 말입니다. 다른 줄이 새 이름과 어긋나게 되면(같은 작품을 이어 만드는 다음 회차) 고치지 말고 어느 줄이 어떻게 어긋나는지 답에서 알리세요.";
const INTO = "로 바";

/** 「활동지와 형성평가는 별도의 새 문서로」가 한 문서로 합쳐 나오고(#2847 67·68묶음), 「1학기랑 2학기 문서를 따로 나눠 줘」가 한 문서 안의 표 둘이 됐다(ch-38a). */
const DOCS_APART =
  "문서를 따로 만들어 달라는 말이면 문서마다 write_document를 한 번씩 부르세요. 나눠 달라고 한 것이 둘이면 제목이 다른 카드 둘이 나와야 하고, 한 문서 안에 제목이나 표로만 나누면 안 됩니다. 문서마다 그것만 따로 써도 되게 제목과 필요한 안내를 갖춥니다. 앞서 만든 다른 문서는 그대로 둡니다.";

export const TURN_NOTES = [
  {
    id: "student",
    when: "학생 모드 대화",
    applies: (t) => Boolean(t.skillGate?.actor?.student),
    text: () => STUDENT_GUIDELINE,
  },
  { id: "language", when: "영어 요청이거나 결과물을 영어로 원함", text: (t) => languageNote(t.message, t) },
  { id: "boundary", when: "Alter가 하지 않는 일(개인정보 등)을 요청", text: (t) => boundaryNote(t.message) },
  { id: "advice", when: "남의 부탁·문의에 어떻게 할지 물음", text: (t) => adviceNote(t.message) },
  { id: "lesson-bundle", when: "여러 차시를 묶은 수업안을 부탁함", text: (t) => lessonBundleNote(t.message) },
  { id: "general-howto", when: "특정 대상 없이 일하는 방법을 물음", applies: (t) => !writesDoc(t) && !asksToWrite(t.message), text: (t) => generalHowToNote(t.message) },
  { id: "given-material", when: "점검할 내용을 요청 글에 적어 줌", text: (t) => givenMaterialNote(t.message) },
  {
    id: "decide-for-me",
    when: "앞 질문을 알아서 정하라고 맡김",
    applies: (t) => decidesForMe(t.message),
    text: () => DECIDE_FOR_ME_NOTE,
  },
  // 응답 작성 화면에서 응답 칸을 채우거나 바꾸는 말은 응답 초안이다(#868 재검증: 결재자·회람 지정).
  {
    id: "form-response-screen",
    when: "양식 응답 작성 화면에서 대화",
    applies: (t) => t.mode === "chat" && hasTool(t, "use_skill"),
    text: (t) => formResponseScreenNote(t.ctx.pageContext),
  },
  { id: "source-draft", when: "발표·시트·홈페이지를 이름으로 말하거나 이 대화에서 만듦", applies: (t) => t.mode === "chat" && !isStudent(t) && hasTool(t, "use_skill"), text: (t) => sourceNote(t.message, t.ctx.pageContext) },
  // 이 대화에서 만든 양식 초안을 고치라는 말이면 그 초안이 있다는 사실(#804).
  { id: "prior-form", when: "이 대화의 앞 양식 초안을 고치라는 말", text: (t) => priorFormNote(t.message, t.ctx.pageContext) },
  // 실린 쓰기 도구와 업무 절차(skills/work)가 하지 않는 일을 시킨 요청이면 그 까닭과 갈 곳(#797 #798 #831).
  {
    id: "not-for",
    when: "이 계정이 받을 수 있는 도구(닫힌 갈래 포함)·업무 절차가 하지 않는 일을 시킴",
    text: (t) => notForNote([...(t.reachable?.() || t.runnable), ...(t.mode === "chat" ? workSkillsHere(t.message, t.ctx.pageContext) : [])], t.message, t.ctx.pageContext),
  },
  // 이번 말이 말한 업무의 흐름(대상 확정 → 카드 → 저장 뒤 확인). 화면만으로 켜진 업무는 싣지 않는다(skills/work).
  {
    id: "work-flow",
    when: "채팅에서 이번 말이 업무(활동·보드·결재 등)를 말함",
    applies: (t) => t.mode === "chat",
    text: (t) => workFlowNote(t.deps.work, t.message, t.runnable, t.ctx.pageContext, { writesDoc: writesDoc(t) }),
  },
  { id: "doc", when: "문서(회의록·가정통신문 등)를 쓰는 턴", applies: (t) => !shiftsPasted(t.message), text: (t) => t.turnDocNote },
  {
    id: "self-in-doc",
    when: "문서를 쓰는 턴에서 사용자가 자신을 '나'로 적음",
    text: (t) => selfInDocNote(t.message, t.ctx.user, Boolean(t.turnDocNote), t.skillGate?.actor?.role),
  },
  { id: "open-design", when: "꾸민 문서를 편집 화면에 열어 둠", applies: (t) => hasTool(t, "write_document"), text: (t) => openDesignNote(t.ctx) },
  { id: "restyle", when: "문서를 편집 화면에 열어 둠", applies: (t) => t.mode === "chat" && !isStudent(t) && hasTool(t, "use_skill"), text: (t) => restyleNote(t.ctx) },
  { id: "edit", when: "앞서 만든 문서를 고쳐 달라는 말", text: (t) => editNote(t.message, t.priorDoc) },
  { id: "doc-file", when: "앞서 만든 문서를 PDF 같은 파일로 받을 수 있는지 물음", text: (t) => docFileNote(t.message, t.priorDoc) },
  // 교사가 학교 평가 항목 이름(수행평가·세특)으로 물으면 수업 평가를 가리킨다는 사실.
  {
    id: "evaluation-term",
    when: "교사가 학교 평가 항목 이름으로 물음(수업 평가 도구가 실렸을 때)",
    applies: (t) => !t.skillGate?.actor?.student && hasTool(t, "get_course_evaluations"),
    text: (t) => evaluationTermNote(t.message, t.ctx.season),
  },
  // 학기 날짜를 물으면 학기 설정의 기간(#801).
  { id: "season-period", when: "학기 날짜를 물음", text: (t) => seasonPeriodNote(t.message, t.ctx.season) },
  // 학교 이름·학교 ID를 물으면 학교 설정 값(#913).
  { id: "school-info", when: "학교 이름·ID를 물음", applies: (t) => !writesDoc(t), text: (t) => schoolInfoNote(t.message, t.ctx.school) },
  { id: "relative-dates", when: "요청에 '다음 주 화요일' 같은 날짜 말이 있음", text: (t) => relativeDatesNote(t.message, t.now, t.timeZone) },
  { id: "given-years", when: "요청에 해 없이 적힌 날짜가 올해가 아님", text: (t) => givenYearsNote(t.message, t.now, t.timeZone) },
  { id: "head-tag", when: "맨 앞이나 맨 뒤에 「[공지]」 같은 말머리를 붙임(#2847 150~154묶음)", text: (t) => headTagNote(t.message) },
  { id: "wrong-weekday", when: "요청에 적힌 날짜와 요일이 맞지 않음", text: (t) => wrongWeekdayNote(t.message, t.now, t.timeZone) },
  { id: "trip-sums", when: "출장비를 편도·하룻밤 값으로 적음", text: (t) => tripSumsNote(t.message) },
  { id: "given-sums", when: "요청에 적힌 금액의 셈이 맞지 않음", text: (t) => givenSumsNote(t.message) },
  { id: "paid-hours", when: "강의 시각과 강사료에 곱한 시간이 다름", text: (t) => paidHoursNote(t.message) },
  { id: "people-sum", when: "반별 인원과 전체 인원이 맞지 않음", text: (t) => peopleSumNote(t.message) },
  { id: "given-clash", when: "준 자료의 두 곳이 서로 맞지 않음(agent/givenClash.js)", text: (t) => t.givenClashNote || "" },
  { id: "edit-now", when: "앞 문서를 고쳐 달라고 함(방법만 되묻고 끝난 턴, ch-08b·21c)", applies: (t) => mayEditDoc(t.message, t.priorDoc), text: () => EDIT_NOW },
  { id: "table-only", when: "일정표·점검표 같은 표 문서만 부탁함(ch-12d)", applies: (t) => t.mode === "chat" && asksTableOnly(t.message), text: () => TABLE_ONLY },
  { id: "open-text", when: "문서 카드 없이 답에 바로 쓴 글을 고쳐 달라고 함(ch-19c·04b)", applies: (t) => t.mode === "chat" && !t.priorDoc, text: (t) => openTextNote({ message: t.message, history: t.input?.history, revises: mayEditDoc(t.message, true), openWork: Boolean(t.ctx.pageContext?.priorFormDraft || t.ctx.pageContext?.priorWebApp || openCardOf(t.ctx)) }) },
  { id: "docs-apart", when: "새 문서나 따로 된 문서를 부탁함(ch-38a, #2847 67묶음)", applies: (t) => t.mode === "chat" && asksNewDoc(t.message), text: () => DOCS_APART },
  { id: "rename-fits", when: "앞 문서의 이름·주제를 다른 것으로 바꿈", applies: (t) => t.message.includes(INTO) && mayEditDoc(t.message, t.priorDoc), text: () => RENAME_FITS },
  { id: "spoken-length", when: "「5분 동안 읽을 글」처럼 말하는 시간으로 분량을 정함", text: (t) => spokenNote(t.message, t.mode === "chat" && hasTool(t, "write_document")) },
  { id: "test-items", when: "문항이나 활동지를 말함", applies: (t) => t.mode === "chat" && (asksToWrite(t.message) || mayEditDoc(t.message, t.priorDoc)), text: (t) => [t.ctx.pageContext?.boardId || t.ctx.pageContext?.formId ? "" : paperNote(t.message), testItemsNote(t.message)].filter(Boolean).join("\n") },
  { id: "asked-lines", when: "「세 줄로」·「두 문장씩」처럼 줄·문장 수를 정함", text: (t) => linesNote(t.message) },
  { id: "asked-steps", when: "「1, 2, 3 단계로」 바꾸라고 함", text: (t) => stepsNote(t.message) },
  { id: "filled-blank", when: "앞 문서에서 비워 둔 값을 알려 줌", applies: (t) => Boolean(t.priorDoc), text: (t) => filledNote(t.message, t.priorDoc.content) },
  { id: "two-receivers", when: "받는 곳과 「귀하」 앞 이름을 함께 적음", text: (t) => receiverNote(t.message, t.priorDoc?.content) },
  { id: "next-week-same", when: "「그다음 주 같은 요일」로 미룬다고 함", applies: (t) => Boolean(t.priorDoc), text: (t) => nextWeekSameNote(t.message, t.priorDoc.content) },
  { id: "web-app-now", when: "이 대화에서 만든 웹 앱이 있음", applies: (t) => Boolean(t.ctx.pageContext?.priorWebApp?.html), text: () => WEB_APP_NOW },
  { id: "doc-slips", when: "고칠 앞 문서의 인원 합·시간당 값이 맞지 않음", applies: (t) => Boolean(t.priorDoc), text: (t) => docSlipsNote(t.message, t.priorDoc.content) },
  { id: "table-sides", when: "표의 위·옆에 무엇을 둘지 말함", text: (t) => tableSidesNote({ message: t.message, doc: t.priorDoc?.content }) },
  { id: "per-whom", when: "앞에서 정한 「한 집에 5권」 같은 기준을 다른 글로 옮김", text: (t) => perWhomNote({ message: t.message, sources: [t.message, priorDocFromHistory(t.input?.history, t.message)?.content, saidText(t.input?.history)] }) },
  { id: "report-budget", when: "예산을 말한 일의 결과 보고서를 부탁함(#2847 78묶음)", text: (t) => reportBudgetNote({ message: t.message, said: saidText(t.input?.history) }) },
  { id: "choice-rounds", when: "1·2·3지망 배정을 부탁함(#2940)", text: (t) => choiceRoundsNote(t.message) },
  { id: "year-shift", when: "작년 문서를 올해 것으로 고쳐 달라고 함", text: (t) => yearShiftNote(t.message) },
  { id: "turn-gaps", when: "차례로 이어지는 시간표를 부탁함(#2947)", text: (t) => turnGapsNote(t.message) },
  { id: "weekday-span", when: "「…부터 …까지 매주 월·수」처럼 되풀이되는 날을 말함", text: (t) => weekdaySpanNote(t.message, t.now, t.timeZone) },
  { id: "personal-letter", when: "한 사람에게 직접 보낼 글을 부탁함", text: (t) => personalLetterNote(t.message) },
  { id: "shared-times", when: "여러 사람의 되는 때·안 되는 때를 줄마다 적음", applies: (t) => hasTool(t, "run_code"), text: (t) => sharedTimesNote(t.message) },
  { id: "school-year", when: "1~2월에 하는 일을 말함", text: (t) => schoolYearNote(t.message, t.now, t.timeZone) },
  // 도구가 돌려보내는 것만으로는 다른 도구(학교 자료 찾기)로 돌아가 활동 이름을 물었다(2026-12-29 tc-grade-spoken).
  { id: "grade-here", when: "채점할 답과 점수를 이번 말에 줌", text: (t) => (gradesGiven(t.message) ? GRADE_HERE : "") },
  { id: "score-scale", when: "수행·지필처럼 만점이 다른 점수를 함께 다룸", text: (t) => scoreScaleNote(t.message) },
  { id: "drive-save", when: "드라이브에 새 파일로 저장해 달라고 함(#3443)", applies: (t) => t.mode === "chat" && hasTool(t, "manage_drive"), text: (t) => driveSaveNote(t.message) },
  { id: "score-cap", when: "문항의 점수를 몇 점으로 바꾸라고 함", text: (t) => scoreCapNote(t.message) },
  { id: "score-bands", when: "점수를 등급으로 나누는 기준을 셋 넘게 적음", text: (t) => scoreBandsNote(t.message) },
  { id: "longer", when: "몇 자로 늘려 달라고 함", text: (t) => longerNote(t.message) },
  { id: "char-count", when: "글자 수를 세어 달라고 함(#2980)", text: (t) => charCountNote(t.message, Boolean(t.priorDoc), docCountLine(t.priorDoc?.content)) },
  { id: "points", when: "한 요소의 배점과 만점을 함께 바꾸라고 함", text: (t) => pointsNote(t.message) },
  { id: "feedback", when: "학생 글을 붙여 주고 피드백을 부탁함", text: (t) => feedbackNote(t.message) },
  { id: "rubric", when: "채점 기준을 쓰거나 고치라고 함(#2981)", text: (t) => rubricNote(t.message, t.priorDoc?.content) },
  {
    id: "open-table",
    when: "앞 답에 표를 보였고 고치던 문서는 없음",
    text: (t) => (priorDocFromHistory(t.input?.history, t.message) ? "" : openTableNote(t.input?.history, t.message)),
  },
  {
    id: "earlier-notes",
    when: "앞에서 메모를 적어 주고 이번에는 그 글을 고치는 말을 함",
    text: (t) => (earlierNotes(t.message, t.input?.history) && !priorDocFromHistory(t.input?.history, t.message) ? EARLIER_NOTES : ""),
  },
  {
    id: "note-actions",
    when: "관찰 메모를 적어 주고 글을 써 달라고 함",
    text: (t) => {
      const lines = givesNotes(t.message) ? noteActionLines(t.message) : "";
      // 상담 시간표의 「16:00은 안 됨」이나 기안의 「수익자 부담」 하나로는 메모가 아니다. 동작이 둘 이상이거나 분량을 말했을 때만.
      if (!lines.includes("\n") && !(givesNotes(t.message) && sentencesAsked(t.message))) return "";
      return lines ? `${noteFill(t.message)}\n메모의 명사형을 풀면 이런 동작입니다. 다른 동작으로 바꿔 쓰지 마세요. ${NOTE_ENDING}\n${lines}` : noteFill(t.message);
    },
  },
  {
    id: "masked-names",
    when: "글을 붙여 주면서 A~C 같은 기호 범위를 말함",
    // 바꾼 글 아래에 「가온 = A」라고 적으면 답을 통째로 옮길 때 이름이 다시 드러난다(2026-12-26 teacher 14차 doc-memo-names).
    applies: (t) => t.message.trim().split("\n").length > 2 && /[A-Z]\s*[~-]\s*[A-Z]/.test(t.message),
    text: () => "글 속 이름을 기호로 바꿔 달라는 말이면, 바꾼 글 앞뒤의 설명에도 원래 이름을 쓰지 마세요. 어느 이름이 어느 기호인지도 적지 말고, 대응표는 따로 보관하라고만 하세요(사용자가 대응표를 달라고 했으면 줍니다).",
  },
  { id: "date-events", when: "요청 날짜에 학교 행사가 있음(미리 읽음)", text: (t) => t.dateEventsNote },
  { id: "sender", when: "학생·학부모가 보낸 글을 붙여 넣음(미리 읽음)", text: (t) => t.senderNote },
  { id: "course-progress", when: "다음 차시 자료를 이어 쓰라는 말(진도 미리 읽음)", text: (t) => t.progressNote },
  { id: "board-address", when: "이름을 말한 보드의 주소를 물음(#1189)·화면 밖 신청서·기안의 낼 양식(미리 읽음)", text: (t) => t.boardAddressNote || "" },
  { id: "my-ai-usage", when: "오늘 내 Alt 사용량·일일 한도를 물음(미리 읽음, #1380)", text: (t) => t.aiUsageNote || "" },
  { id: "other-school", when: "요청에 지금 학교가 아닌 다른 학교 이름이 나옴(미리 읽음, #1381)", text: (t) => t.otherSchoolNote || otherSchoolReaderNote(t.message) },
  { id: "from-record", when: "겪은 일의 기록을 주고 글을 써 달라고 함", text: (t) => (writesFromRecord(t.message, saidText(t.input?.history)) ? FROM_RECORD_NOTE : "") },
  {
    id: "setting-candidate",
    when: "설정을 바꿔 달라는 말에 맞는 설정이 하나뿐임(찾기 단계 생략)",
    text: (t) => (hasTool(t, "change_setting") && asksToChange(t.message) ? settingCandidateNote(t.message) : ""),
  },
  // data: 남이 쓴 글이 든 자료. 시스템 프롬프트가 아니라 이번 말 앞에 데이터로 싣는다(index.js, core/untrusted.js).
  { id: "screen-data", when: "화면이 데이터를 보냄(미리 읽음, agent/screenPreread.js)", data: true, text: (t) => t.screenNote || "" },
  { id: "school-sheet", when: "시간표를 맞춰 볼 말(미리 모음, tools/lib/schoolSheet.js)", text: (t) => (t.ctx?.schoolSheet ? SHEET_NOTE : "") },
  { id: "school-sheet-data", when: "시간표를 맞춰 볼 말(미리 모음)", data: true, text: (t) => sheetBlock(t.ctx?.schoolSheet) },
  { id: "tool-prereads", when: "실린 도구가 턴 앞 자료를 미리 읽음(agent/toolPrereads.js)", text: (t) => t.toolNotes || "" },
  { id: "tool-data", when: "남이 쓴 글을 돌려주는 도구가 턴 앞 자료를 미리 읽음(agent/toolPrereads.js)", data: true, text: (t) => t.toolData || "" },
  // 답하기 전에 꼭 볼 도구(agent/requiredReads.js)를 첫 호출 앞에 알린다. 되돌림과 같은 규칙이다.
  {
    id: "required-reads",
    when: "이번 말에 먼저 볼 도구가 정해짐(requiredReads)",
    text: (t) =>
      requiredReadsNote(
        requiredReads({ message: t.message, season: t.ctx.season, toolNames: t.runnable.map((tool) => tool.name), student: isStudent(t), screenRead: Boolean(t.screenNote), given: worksOnGiven(t.input) })
      ),
  },
  { id: "move-boards", when: "보드 화면에서 글을 다른 보드로 옮기는 일을 말함(미리 셈, #1261)", text: (t) => t.moveBoardsNote || "" },
  { id: "list-referent", when: "「두 번째 …」처럼 앞 답 번호 목록의 한 줄을 차례로 가리킴", text: (t) => listReferentNote(t.message, t.input?.history) },
  { id: "pasted-instruction", when: "붙여 넣은 글 안에 Alter에게 시키는 문장이 있음", text: (t) => pastedInstructionNote(t.message) },
  {
    id: "pasted-table",
    when: "이번 말에 학생 표를 붙여 넣거나 첨부함",
    text: (t) => pastedTableNote(t.pastedTable, { evaluationTool: hasTool(t, "save_course_evaluations") }),
  },
  {
    id: "school-place",
    when: "학기에 등록되지 않은 사람의 대화",
    applies: (t) => t.skillGate?.flags?.schoolPlace === true,
    text: () => SCHOOL_PLACE_GUIDELINE,
  },
  {
    id: "past-season",
    when: "활성화되지 않은 학기의 대화",
    applies: (t) => t.skillGate?.flags?.seasonActive === false,
    text: () => PAST_SEASON_GUIDELINE,
  },
  {
    id: "external-catalog",
    when: "학원이 허용한 외부 도구가 있음",
    applies: (t) => t.deps.externalToolCount > 0,
    text: (t) => externalCatalogNote(t.externalTools),
  },
  // 초안 단계(규칙 분기)가 멈추며 확인한 사실(runners/chat/run.js).
  { id: "dispatch", when: "초안 단계가 멈추며 사실을 넘김", text: (t) => String(t.input.dispatchNote || "").slice(0, 400) },
  // 계획 카드에서 「진행」을 누른 턴: 카드의 단계를 그대로 한다(agent/agentPlan.js).
  { id: "plan", when: "계획 카드에서 진행", text: (t) => String(t.input.planNote || "").slice(0, 800) },
  { id: "next-ask", when: "사람이 보는 채팅(답 끝에 추천 글 한 줄, agent/nextAsk.js)", text: (t) => t.nextAskNote || "" },
];
