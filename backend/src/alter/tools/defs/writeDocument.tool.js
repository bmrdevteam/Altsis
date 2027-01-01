/**
 * 일반 문서 작성. 수업 계획안·안내문·보고서·회의록처럼 학교 양식이나 보드와 상관없는 글을
 * 에이전트가 바로 써서 문서 초안(파일 카드: 미리보기·PDF·마크다운 받기)으로 돌려준다.
 *
 * 2026-12-10 사용 테스트에서 "수업 계획안을 만들고 싶어"가 시간표·출력 양식 설계 스킬(form-draft)로 갔다.
 * 기본 문서를 쓰는 도구가 없어서였다. 저장하지 않으므로 확인 카드가 필요 없다.
 */

import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { onlyAsks, postsToBoard } from "../../routing/rules/intent.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { contractFor, requestLanguage, writtenIn } from "../../core/docContracts.js";
import { loadDocTemplate } from "../lib/docTemplate.js";
import { filingFirst } from "../lib/filingGuard.js";
import { pageRecordFirst } from "../lib/pageRecordGuard.js";
import { classRecordFirst } from "../lib/classRecordGuard.js";
import { designFact, keepMarks, marksFirst } from "../lib/openDesign.js";
import { recountedTitle } from "../../core/titleCount.js";
import { revaluedTitle } from "../../core/titleValue.js";
import { splitNextAsk } from "../../core/nextAsk.js";
import { changeLine, editCheck, isDocEdit, ownTitleOf, renamedFrom, titleFor, unmarkDoc } from "../../core/draftEdit.js";
import { wrongKeys } from "../../core/keyValues.js";
import { optionMiss } from "../../core/testItems.js";
import { movedChoicesNote } from "../../core/givenChoices.js";
import { overLimitNote } from "../../core/charLimit.js";
import { lengthLine, lengthMiss, pageMiss, shortenMiss } from "../../core/docLength.js";
import { missingLessons } from "../../core/lessonSpan.js";
import { asksIntoDoc, asksOnePage, asksShorter, shortGoal } from "../../routing/rules/intoDoc.js";
import { lessonsAsked } from "../../routing/rules/lessonSpan.js";
import { dateNotes, pastPlanDays } from "../../core/weekendFacts.js";
import { withWrittenDay } from "../../core/writtenDay.js";
import { scoreGaps } from "../../core/scoreBands.js";
import { wrongTripCosts, wrongDeltas } from "../../core/askedCounts.js";
import { wrongPaidHours } from "../../core/paidHours.js";
import { wrongUnitSums } from "../../core/unitSums.js";
import { missingAsked, missingGiven } from "../../core/askedParts.js";
import { blankSections, withLaterInPlace, withoutInlineAnswers, withoutLookupTalk, withoutOwnTitle } from "../../core/docCare.js";
import { wrongWeekdayColumn } from "../../core/weekdayColumn.js";
import { webPageFrom } from "../../core/webPage.js";
import { zoneOf } from "../../core/time.js";
import { amountWords, withApprovalEnd, withLetterEnd, withoutUnknownColumns, wrongWeekdays } from "../../../services/docForm/official.js";
import { exemplarLeaks } from "../../core/exemplars.js";
import { wrongPoints, wrongSpokenSums, wrongSums } from "../../../services/docForm/sums.js";

const TITLE_MAX = 120;

/** 묻기만 한 말에는 문서를 다시 쓰지 않는다. 모델에게 질문에 답하라고 한 번만 돌려준다: 코드의 짐작이 틀렸으면 다시 부른 문서를 받는다. */
const QUESTION_ONLY =
  "사용자는 이번 말에서 글을 쓰거나 고쳐 달라고 하지 않고 묻기만 했습니다. 문서를 다시 쓰지 말고 질문에 답하세요. 받기·옮기기는 이미 있는 카드의 버튼(PDF 받기, 마크다운 받기, 이동해 채우기)으로 합니다. 이번 말에 문서를 바꿔 달라는 부탁이 분명히 있으면 같은 인자로 한 번 더 부르세요.";
const CONTENT_MAX = 20000;
// 앱·게임(실행하는 HTML 페이지)은 웹 앱 도구가 만든다(make_web_app·edit_web_app, core/webApp.js). 종류는 도구가 정한다.
// 이 도구에 페이지가 오면 한 번 돌려보낸다. 2026-12-19 측정: 같은 「앱 만들어줘」가 본문 모양 짐작으로 앱·글 문서로 갈렸다.
const PAGE_TO_WEB_APP =
  "HTML 페이지는 문서가 아니라 웹 앱입니다. 앱·게임·도구를 새로 만들면 make_web_app, 이 대화에 있는 앱을 고치면 edit_web_app을 부르세요. 코드를 글로 설명하는 문서가 맞으면 같은 인자로 write_document를 다시 부르세요.";
const PICKED_RESPONSE = "사용자가 이 응답 화면에서 「응답」 스킬을 골랐습니다. 따로 문서를 만들지 말고 use_skill skillId form-response-draft(request에 사용자 말 그대로, material에 사용자가 준 내용)로 이 응답의 칸을 채우세요.";
// 요청한 언어와 다른 본문은 한 번 돌려보내 다시 쓰게 한다. 프롬프트가 한국어라 저가 모델은 영어 요청에도
// 한국어로 쓰곤 했다(2026-12-11 측정: 영어 조기 하교 안내가 한국어 문서로 나옴).
const WRONG_LANGUAGE =
  "The user asked in English (or asked for English). Rewrite this document in English and call write_document again with the English title and content.";

// 「공지를 게시판에 써 줘」는 보드 글쓰기다. 일반 문서 카드로 만들면 어느 게시판에 올릴지 다시 고르고 새 글 화면으로
// 옮겨 손으로 저장해야 했다(#844 재테스트: 문서 초안 규칙을 막자 모델이 write_document로 같은 문서 카드를 만듦).
export const BOARD_POST_NOT_DOCUMENT =
  "문서 카드를 만들지 않았습니다. 게시판에 글을 써 달라는 말이라 write_post(action create)로 그 보드에 비공개 초안 글을 올리는 확인 카드를 내세요. 사용자가 준 제목 표시(예: [Muse 시험])는 제목에 그대로 두세요. 어느 보드인지 모르면 ask_user로 물으세요.";

/**
 * 보드 글쓰기 도구가 이번 턴에 있고, 보드 글 편집 화면(그 글을 채우는 곳)이 아닐 때만 돌려보낸다.
 * 앞 문서를 고친 글이면 두고(「친근한 게시판 말투로 바꿔 줘」, #2858), 한 턴에 한 번만 돌려보낸다: 부를 때마다
 * 거절하니 모델이 두 번 실패한 뒤 쓴 글 없이 「위 답에 있습니다」로 끝냈다.
 */
const boardPostInstead = (ctx, args) =>
  !ctx.turnFacts?.boardPostAsked &&
  !(ctx.priorDoc && isDocEdit(ctx.userMessage ?? ctx.message ?? "", ctx.priorDoc, args.title, args.content)) &&
  ctx.pageContext?.pageType !== "document" &&
  wantsBoardWork(ctx.deps || {}, "board") &&
  postsToBoard(ctx.userMessage ?? ctx.message ?? "");

/** 고치기 스킬이 앞 문서를 고친 글인가. 말투로 다시 짐작하지 않는다: 제목의 시간이 함께 바뀌면 새 문서로 보아 앞 판이 접히지 않았다(#3223 145묶음). 다른 종류의 글이 됐으면 새 문서다. */
const editsPrior = (ctx, title) => ctx.editing === true && contractFor({ title })?.id === contractFor({ title: ctx.priorDoc.title })?.id;

/** 여러 차시 수업안을 부탁했는데 어느 차시의 계획이 없으면 돌려보낸다(#2895). 두 번까지: 첫 되돌림에 개요 표만 더해 온 일이 있다. */
const LESSON_TRIES = 2;
const lessonsFirst = (ctx, request, content) => {
  const total = lessonsAsked(request);
  const missing = total && ctx.turnFacts && (ctx.turnFacts.lessonsAsked || 0) < LESSON_TRIES ? missingLessons(content, total) : [];
  if (!missing.length) return null;
  ctx.turnFacts.lessonsAsked = (ctx.turnFacts.lessonsAsked || 0) + 1;
  const note = `부탁은 ${total}차시 묶음인데 ${missing.map((n) => `${n}차시`).join(", ")} 계획이 문서에 없습니다(개요 표의 한 줄이나 두세 줄 요약은 계획이 아닙니다). 「${total}차시」는 수업의 개수입니다. 차시마다 제목(## 1차시: …)을 두고 그 아래 그 차시의 도입·전개·정리 활동을 분 단위 시간과 함께 모두 써서, 한 문서로 다시 부르세요.`;
  return { summary: note, error: note, redo: true, display: "빠진 차시를 채우는 중" };
};

/**
 * 앞 문서에 넣어 달라는 말인데 넣을 것만 새 글로 써 왔으면 한 번 돌려보낸다(#2917: 「확인 퀴즈를 문서에 바로 붙여 줘」에 퀴즈만 따로 만듦).
 * 정말 다른 글이면 모델이 같은 인자로 다시 부른다.
 */
const intoPriorFirst = (ctx, request, title, content) => {
  const prior = ctx.priorDoc;
  if (!prior || !ctx.turnFacts || ctx.turnFacts.intoPriorAsked || !asksIntoDoc(request) || isDocEdit(request, prior, title, content)) return null;
  ctx.turnFacts.intoPriorAsked = true;
  const note = `사용자의 말은 앞 문서 「${prior.title}」에 넣거나 고쳐 달라는 말로 보이는데, 쓴 글은 앞 문서에 없는 새 글입니다. 앞 문서에 넣어 달라는 것이면 앞 문서 전체에 이 내용을 알맞은 자리에 넣어 제목 「${prior.title}」 그대로 다시 부르세요. 앞 문서와 다른 글을 따로 부탁한 것이면 같은 인자로 다시 부르세요.`;
  return { summary: note, error: note, redo: true, display: "앞 문서에 넣는 중" };
};

/** 표의 합계가 칸과 다르거나, 날짜의 요일이 달력과 다르거나, 정답 번호의 보기가 정답 값과 다르면 한 번 돌려보내 고치게 한다. 사용자가 준 틀린 합계를 그대로 옮긴 것일 수도 있어 두 번 막지 않는다. */
const sumsFirst = (ctx, request, content) => {
  const asked = { request, before: ctx.priorDoc?.content, after: content };
  const wrong = ctx.turnFacts && !ctx.turnFacts.sumsAsked ? [...wrongDeltas(asked), ...wrongTripCosts(asked), ...(ctx.priorDoc ? wrongPaidHours(asked) : []), ...wrongSums(content), ...wrongSpokenSums(content), ...wrongPoints(content), ...wrongWeekdays(content), ...wrongWeekdayColumn(content, ctx.now ? new Date(ctx.now) : undefined, zoneOf(ctx)), ...wrongKeys(content), ...exemplarLeaks(content, `${request}\n${ctx.heard ?? ""}\n${ctx.school?.schoolName ?? ""}\n${ctx.user?.userName ?? ""}`), ...scoreGaps(content).slice(0, 3), ...wrongUnitSums(content).map((one) => `「${one.label}」 줄 ${one.parts.join("+")}=${one.sum}${one.unit}, 적은 합계 ${one.said}${one.unit}`)] : [];
  if (!wrong.length) return null;
  ctx.turnFacts.sumsAsked = true;
  const note = `문서의 셈이나 말한 수, 요일, 정답 번호, 채점 단계가 맞지 않습니다: ${wrong.slice(0, 6).join("; ")}. 칸의 값과 합계 가운데 틀린 쪽, 날짜와 요일 가운데 틀린 쪽(제목·머리글의 기간과 연도도 함께), 정답 번호를 고치고, 채점 단계의 빈 점수는 0점부터 만점까지 이어지는 구간으로 채워 문서 전체로 다시 부르세요. 사용자가 준 값이 틀린 것이면 고친 까닭을 답에 알리세요.`;
  return { summary: note, error: note, redo: true, display: "합계와 요일을 맞추는 중" };
};

/** 앞날의 준비를 이미 지난 날짜에 잡은 계획표는 한 번 돌려보내 남은 날로 다시 나누게 한다. */
const planDaysFirst = (ctx, title, content) => {
  const past = ctx.turnFacts && !ctx.turnFacts.planDaysAsked ? pastPlanDays({ title, content, now: ctx.now ? new Date(ctx.now) : undefined, zone: zoneOf(ctx) }) : [];
  if (!past.length) return null;
  ctx.turnFacts.planDaysAsked = true;
  const note = `계획표에 오늘보다 앞서 할 수 없는 날짜가 있습니다: ${past.slice(0, 5).join(", ")}. 그 일들을 오늘부터 행사 전까지 남은 날에 실제 날짜로 다시 나누고(급한 일부터, 겹치는 일은 합쳐) 문서 전체로 다시 부르세요. 남은 날이 빠듯하면 답에서 가장 급한 일을 한 문장으로 짚으세요. 이미 끝난 일을 적은 기록이거나 사용자가 정한 날짜면 같은 인자로 다시 부르세요.`;
  return { summary: note, error: note, redo: true, display: "지난 날짜를 옮기는 중" };
};

/** 항목 하나를 「(추후 작성)」으로 통째로 비웠으면 한 번 돌려보낸다: 적어 달라던 「앞으로 어떻게 할지」가 빈칸으로 나갔다(teacher 23차 tw-accident). */
const blanksFirst = (ctx, content) => {
  const blank = ctx.turnFacts && !ctx.turnFacts.blanksAsked ? blankSections(content) : [];
  if (!blank.length) return null;
  ctx.turnFacts.blanksAsked = true;
  const note = `제목만 있고 내용이 비어 있는 항목이 있습니다: ${blank.join(", ")}. 사용자가 적어 달라고 한 항목이면 준 사실에 맞는 제안으로 채우고 「(제안)」이라고 밝히세요. 이미 한 일처럼 쓰지는 마세요. 학생 소감이나 교사의 말처럼 실제 사람이 한 말을 적는 자리는 지어내어 채우지 말고, 받아서 넣을 자리로 비워 둔 채 같은 인자로 다시 부르세요. 부탁하지 않은 항목이면 제목째 빼세요. 빈칸 양식을 부탁받은 것이면 같은 인자로 다시 부르세요.`;
  return { summary: note, error: note, redo: true, display: "빈 항목을 채우는 중" };
};

/** 「시간표, 역할 분담, 안전 계획까지」로 늘어놓은 항목이 문서에 없으면 한 번 돌려보낸다(core/askedParts.js). */
const partsFirst = (ctx, request, content) => {
  const fresh = ctx.turnFacts && !ctx.priorDoc && !ctx.turnFacts.partsAsked;
  const missing = fresh ? missingAsked(request, content) : [];
  const dropped = fresh ? missingGiven(request, content) : [];
  if (!missing.length && !dropped.length) return null;
  ctx.turnFacts.partsAsked = true;
  if (dropped.length) {
    const note = `사용자가 준 글에 있던 줄이 문서에서 빠졌습니다: ${dropped.join(", ")}. 그 이름의 항목을 두고, 준 내용을 이번 값에 맞게 고쳐 담아 문서 전체로 다시 부르세요. 사용자가 빼라고 한 줄이면 같은 인자로 다시 부르세요.`;
    return { summary: note, error: note, redo: true, display: "빈 항목을 채우는 중" };
  }
  const note = `사용자가 넣어 달라고 한 항목이 문서에 보이지 않습니다: ${missing.join(", ")}. 그 이름의 제목을 두고 부탁한 상황(때·장소·인원)에 맞는 구체적인 내용으로 채워 문서 전체로 다시 부르세요. 다른 이름으로 이미 담았으면 제목을 사용자가 말한 이름으로 바꾸세요.`;
  return { summary: note, error: note, redo: true, display: "빈 항목을 채우는 중" };
};

/** 부탁한 글자 수를 크게 벗어났으면 센 값을 알려 한 번 다시 쓰게 한다. 모델은 제 글의 길이를 세지 못한다. */
const LIMIT_ASKS = 2;
const lengthFirst = (ctx, request, content, title) => {
  // 넘으면 안 되는 글자 수(「90자 이내」)는 조금만 넘어도 돌려보낸다(core/charLimit.js).
  const over = ctx.turnFacts && (ctx.turnFacts.limitAsks || 0) < LIMIT_ASKS ? overLimitNote({ request, heard: ctx.userHeard, prior: ctx.priorDoc?.content, title, content }) : "";
  if (over) {
    ctx.turnFacts.limitAsks = (ctx.turnFacts.limitAsks || 0) + 1;
    return { summary: over, error: over, redo: true, display: "분량을 맞추는 중" };
  }
  const miss = ctx.turnFacts && !ctx.turnFacts.lengthAsked ? lengthMiss(request, content, title) : null;
  if (!miss) return null;
  ctx.turnFacts.lengthAsked = true;
  const note = `${lengthLine(miss)}. 중요한 내용은 지키면서 문장을 ${miss.real > miss.asked ? "덜어" : "더해"} 본문을 ${miss.asked}자에 가깝게 맞춰 문서 전체로 다시 부르세요.`;
  return { summary: note, error: note, redo: true, display: "분량을 맞추는 중" };
};

/** 오지선다를 부탁했는데 보기 수가 다르거나, 사용자가 적어 준 보기의 번호나 글을 바꿨으면 한 번 돌려보낸다(core/testItems.js, core/givenChoices.js). */
const optionsFirst = (ctx, request, content) => {
  const note = ctx.turnFacts && !ctx.turnFacts.optionsAsked ? optionMiss(request, content) || movedChoicesNote(request, content) : "";
  if (!note) return null;
  ctx.turnFacts.optionsAsked = true;
  return { summary: note, error: note, redo: true, display: "보기 수를 맞추는 중" };
};

/**
 * 짧게 줄여 달라는데 앞 문서와 길이가 비슷하면 한 번 돌려보낸다(core/docLength.js shortenMiss).
 * 견줄 것은 앞 턴의 문서다. 이번 턴에 막 줄인 글(docNow)과 견주면 오타만 고쳐 다시 내도 또 줄이라고 한다(2026-12-27 fix3160a: 896자 → 491자 → 239자).
 */
const shorterFirst = (ctx, request, content) => {
  if (!ctx.turnFacts || ctx.turnFacts.lengthAsked) return null;
  const over = ctx.priorDoc?.content && asksOnePage(request) ? pageMiss(content) : null;
  if (over) {
    ctx.turnFacts.lengthAsked = true;
    const note = `한 장으로 줄여 달라는 말인데 이 글은 인쇄하면 ${over.pages}장쯤입니다. ${over.cut}줄만 더 덜어 다시 부르세요. 제목은 통째로 빼지 말고 그 아래를 한두 줄로 합치며, 표의 긴 칸은 짧은 구로 쓰세요. 사용자가 남기라고 한 부분은 한 항목도 빼지 않고, 정한 날짜·시각·값도 그대로 둡니다.`;
    return { summary: note, error: note, redo: true, display: "더 짧게 줄이는 중" };
  }
  const miss = asksShorter(request) ? shortenMiss(ctx.priorDoc?.content, content, shortGoal(request, ctx.priorDoc?.content)) : null;
  if (!miss) return null;
  ctx.turnFacts.lengthAsked = true;
  const note = `전체를 줄여 달라는 말인데 앞 문서 ${miss.before}자가 ${miss.after}자로 ${miss.after > miss.before * 0.8 ? "거의 그대로입니다" : "덜 줄었습니다"}. 비슷한 줄은 합치고 어디에나 맞는 주의와 빈칸뿐인 표는 빼서 ${miss.want}자 안팎으로 다시 부르세요. 사용자가 정한 날짜·시각·값은 남깁니다. 한 부분만 줄여 달라는 말이면 같은 인자로 다시 부르세요.`;
  return { summary: note, error: note, redo: true, display: "더 짧게 줄이는 중" };
};

/**
 * 앞 문서와 견주어 달라진 곳. 문서는 버리지 않고 내고, 부탁한 변화인지는 요청을 아는 모델이 가린다.
 * 전에는 오류로 돌려보냈는데, 말투·표로 바꾸는 부탁도 제목이 달라져 걸렸고 모델이 다시 부르지 않으면 쓴 글이
 * 사라진 채 「위 답에 있습니다」로 끝났다(#2858).
 */
const editRecheck = (problems) =>
  [
    "카드는 냈습니다. 코드가 앞 문서와 견주어 본 결과:",
    ...problems.map((p) => `- ${p}`),
  ].join("\n");
/** 위 결과를 보고 할 일. 데이터 칸 밖에 싣는다(agent/toolGuide.js). */
const EDIT_AGAIN =
  "앞 문서와 달라진 곳이 사용자가 부탁한 변화(말투·꼴·분량·뺄 것)이면 그대로 끝내세요. 부탁하지 않은 것이 바뀌었거나 빠졌으면 앞 문서에서 되살려 같은 제목으로 write_document를 한 번 더 부르세요.";

/** 제가 쓴 오타를 알고도 「고칠까요?」로 끝냈다(2026-12-26 teacher·문서 측정 세 번). 알았으면 고쳐서 낸다.
 * 「다시 부르세요」로 시작하면 다시 쓰라는 남의 지시로 읽고 답에 「따르지 않았습니다」라고 적는다(teacher21 tc-lesson-next). */
const OWN_SLIP = "문서는 카드로 나갔으니 바로 답하면 됩니다. 방금 쓴 본문에 오타나 틀린 값이 있는 것을 스스로 알았을 때만, 답에 적거나 고칠지 묻지 말고 고친 문서 전체로 한 번 더 부르세요.";

/** 고칠 본문: 이번 턴에 이미 고쳤으면 그 본문, 아니면 앞 턴의 문서. */
export const sameName = (a, b) => Boolean(b) && String(a).replace(/\s+/g, "") === String(b).replace(/\s+/g, "");
export const openDocOf = (ctx) => ctx?.turnFacts?.docNow || ctx?.priorDoc || null;

/** 본문 없이 이름만 되풀이한 문서. 「placeholder」 한 낱말뿐인 카드가 진짜 보고서 앞에 하나 더 나갔다(2026-12-29 ch-07a). */
const isBlankDoc = (title, content) => !content || /^placeholder$/i.test(content.trim()) || content.replace(/^#+\s*/, "").trim() === title.trim();

/**
 * 이번 턴에 다 쓴 문서와 같은 이름으로 한 줄짜리 토막이 또 왔는가. 그대로 받으면 같은 제목이라 다 쓴 문서를 덮는다
 * (core/draftBundle.js): 「첫 번째 카드가 실제 회의록」이라고 답하는데 화면에는 「placeholder」만 남았다(네 번: ch-08d·31b·52a·55a).
 */
const STUB_SHARE = 0.1;
const isStubAfter = (doc, title, content) =>
  sameName(title, doc?.title) && !content.trim().includes("\n") && content.length < doc.content.length * STUB_SHARE;
const ALREADY_OUT = "이 문서는 앞의 호출에서 이미 다 써서 카드로 나갔고, 방금 보낸 토막은 버렸습니다. 다시 부르지 말고 나간 문서를 바탕으로 답하세요. 카드는 하나뿐입니다.";

export default defineTool({
  name: "write_document", mcp: "off",
  label: "문서 작성",
  description:
    "계획안·안내문·보고서·회의록·편지 같은 글 문서를 써서 미리보기·내려받기 카드로 보여 줍니다. 저장하지 않습니다.",
  makes: "문서·안내문·보고서 같은 글 결과물",
  input: z
    .object({
      // 길이는 handler가 자른다. 기록 머리 줄을 흉내 낸 긴 제목도 받아서 이름만 남긴다(unmarkDoc).
      title: z.string().min(1).max(TITLE_MAX * 4),
      content: z.string().min(1).max(CONTENT_MAX),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: [
    "문서를 만들어 달라면(수업 계획안·안내문·가정통신문·보고서·회의록·계획서·편지 등) write_document에 문서 이름(title)과 마크다운 본문(content)을 한 번에 써서 넘기세요. 사용자가 정한 형식·분량이 먼저입니다. 정하지 않았으면 문서 종류의 필수 항목을 갖춘 완성본으로 씁니다. 모르는 날짜·장소는 '(추후 안내)'로, 모르는 연락처는 쓰지 않습니다. 대화 답은 한두 문장이면 됩니다. 확인을 묻지 않습니다. 고칠 때만 다시 쓰고, 받기·옮기기는 카드 버튼을 안내합니다. 짧은 시·인사말·문장은 답에 바로 쓰세요.",
    "게시판·보드에 글을 써 달라면 write_document가 아니라 write_post입니다.",
    "양식(form-draft)은 사용자가 '양식'을 설계·만들어 달라고 분명히 말할 때만 씁니다. 문서를 양식으로 만들지 마세요.",
  ],
  include: chatOnly,
  preread: loadDocTemplate,
  async handler(ctx = {}, rawArgs = {}) {
    if (ctx.priorDraft && !ctx.turnFacts?.questionTold && onlyAsks(ctx.userMessage ?? ctx.message ?? "")) {
      if (ctx.turnFacts) ctx.turnFacts.questionTold = true;
      return { summary: QUESTION_ONLY, display: "앞서 만든 문서를 그대로 둠", readOnly: true, redo: true }; // error 없는 redo: 같은 인자로 다시 불러도 고리가 막지 않고, 다시 부르라고 재촉하지도 않는다
    }
    if (boardPostInstead(ctx, rawArgs)) {
      if (ctx.turnFacts) ctx.turnFacts.boardPostAsked = true;
      return { summary: BOARD_POST_NOT_DOCUMENT, error: BOARD_POST_NOT_DOCUMENT, redo: true, redoWith: "write_post", readOnly: true };
    }
    const filing = filingFirst(ctx);
    if (filing) return filing;
    const record = pageRecordFirst(ctx);
    if (record) return record;
    // 앞 턴 기록 머리 줄("[작성한 웹 문서「…」…]")을 흉내 낸 제목·본문은 그 줄을 떼고 받는다.
    const { content: said, marked } = keepMarks(ctx, splitNextAsk(rawArgs.content).text); // 디자인 번호([[3]])는 떼어 두고 끝에서 입힌다
    const unmarked = unmarkDoc({ title: rawArgs.title, content: said });
    // 확인에 걸려 다시 쓰는 중이면 방금 쓴 글이 아니라 앞 문서와 견준다. 방금 쓴 글에는 새 제목이 이미 있어 카드 이름만 「(50분)」으로 남았다(#3223 144묶음).
    const base = sameName(openDocOf(ctx)?.title, ctx.priorDoc?.title) ? ctx.priorDoc : openDocOf(ctx);
    const named = (ownTitleOf(unmarked, openDocOf(ctx)) || renamedFrom(unmarked, base, ctx.userMessage ?? ctx.message) || unmarked.title || titleFor(unmarked.content, openDocOf(ctx))).slice(0, TITLE_MAX);
    // 앞 수업안의 「2차시」로 새 활동지의 이름을 고치면 안 된다. 같은 이름으로 넘긴 고친 문서만 본다.
    const title = sameName(named, openDocOf(ctx)?.title) ? recountedTitle(named, { request: ctx.userMessage ?? ctx.message, content: unmarked.content, prior: openDocOf(ctx).content }) : named;
    // 마지막 줄에 홀로 남은 따옴표는 인자를 닫으려다 본문에 섞인 것이다(2026-12-26 teacher 측정 성적 분석).
    const trimmed = [];
    const undated = withLetterEnd(withApprovalEnd(withoutUnknownColumns(amountWords(unmarked.content.slice(0, CONTENT_MAX).replace(/\n\s*["'”’]\s*$/, "")), trimmed, [ctx.userMessage ?? ctx.message, ctx.heard, openDocOf(ctx)?.content].filter(Boolean).join("\n"))));
    const plain = withoutLookupTalk(withoutInlineAnswers(undated), ctx.userMessage ?? ctx.message);
    const placed = withLaterInPlace(title, plain);
    const cared = withoutOwnTitle(placed, ctx.user?.userName);
    const content = withWrittenDay(cared, { said: ctx.userMessage ?? ctx.message, prior: openDocOf(ctx)?.content, now: ctx.now ? new Date(ctx.now) : undefined, zone: zoneOf(ctx) });
    const records = await classRecordFirst(ctx, { title });
    if (records) return records;
    const out = ctx.turnFacts?.docNow;
    if (out && (isStubAfter(out, title, content) || (sameName(title, out.title) && isBlankDoc(title, content)))) return { summary: ALREADY_OUT, display: "앞서 만든 문서를 그대로 둠", readOnly: true };
    if (!title || isBlankDoc(title, content)) {
      // 무엇이 비었고 어떤 칸이 왔는지 밝힌다. 모델이 맞게 다시 부르고, 측정 기록으로 까닭도 알 수 있다.
      const why = `문서 ${[title ? "" : "이름(title)", isBlankDoc(title, content) ? "본문(content)" : ""].filter(Boolean).join("과 ")} 칸이 비었습니다. 받은 칸: ${Object.keys(rawArgs).join(", ").slice(0, 80) || "없음"}. title과 content를 한 번에 넘기세요.`;
      return { summary: why, error: why };
    }
    // 영어를 바란 요청에 한국어 본문만 돌려보낸다. 반대(한국어 요청의 영문 편지)는 막지 않는다.
    const language = requestLanguage(ctx.userMessage ?? ctx.message ?? "");
    if (language === "en" && !writtenIn(content, "en") && !ctx.turnFacts?.languageRetried) {
      if (ctx.turnFacts) ctx.turnFacts.languageRetried = true;
      return { summary: WRONG_LANGUAGE, error: WRONG_LANGUAGE, redo: true, display: "영어로 다시 쓰는 중" };
    }
    // 앞 문서를 고친 것이면 코드가 앞 문서와 견주어, 달라진 곳을 결과에 적는다.
    const request = ctx.userMessage ?? ctx.message ?? "";
    let editNote = "";
    let edited = false;
    const guide = [];
    // 사용자가 HTML로 달라고 했는데 글 문서를 쓰면 한 번 돌려보낸다(#2147: 「웹 문서(HTML)로」가 일반 문서 카드로 나옴).
    const saidHtml = /\bhtml\b/i.test(request) && !/\bhtml\b|<\w/i.test(content.slice(0, 200));
    if (ctx.pageContext?.pickedSkill === "form-response-draft" && ctx.turnFacts && !ctx.turnFacts.pickedResponseAsked) {
      ctx.turnFacts.pickedResponseAsked = true; // 응답 칩을 고른 턴은 따로 문서가 아니라 그 응답의 칸을 채운다(#2407)
      return { summary: PICKED_RESPONSE, error: PICKED_RESPONSE, redo: true, redoWith: "use_skill", display: "응답 초안으로 다시 보는 중" };
    }
    if ((webPageFrom(content) || saidHtml) && ctx.turnFacts && !ctx.turnFacts.pageToWebAppAsked) {
      ctx.turnFacts.pageToWebAppAsked = true;
      return { summary: PAGE_TO_WEB_APP, error: PAGE_TO_WEB_APP, redo: true, display: "웹 앱으로 다시 보는 중" };
    }
    const again = marksFirst(ctx, content, marked) || intoPriorFirst(ctx, request, title, content) || sumsFirst(ctx, request, content) || planDaysFirst(ctx, title, content) || blanksFirst(ctx, content) || partsFirst(ctx, request, content) || optionsFirst(ctx, request, content) || lengthFirst(ctx, request, content, title) || shorterFirst(ctx, request, content) || (!ctx.priorDoc && lessonsFirst(ctx, request, content));
    if (again) return again;
    if (ctx.priorDoc && (isDocEdit(request, ctx.priorDoc, title, content) || editsPrior(ctx, title))) {
      const { changes, problems } = editCheck({ prior: ctx.priorDoc, content, request });
      // 전체를 줄여 달라는 턴에 빠진 항목은 부탁한 변화다. 되살려 다시 쓰라는 말은 부탁과 어긋난다(2026-12-27 fix3150: 받아들인 글을 세 번 모두 한 번 더 썼다). 단계 시간이 바뀐 것은 줄이는 말이어도 본다.
      const recheck = problems.length > 0 && !ctx.turnFacts?.editRetried && !(asksShorter(request) && !changes.length);
      if (ctx.turnFacts) Object.assign(ctx.turnFacts, { docEdit: { changes, problems }, editRetried: true });
      edited = true;
      if (recheck) guide.push(EDIT_AGAIN);
      editNote = [
        changeLine(changes),
        recheck ? editRecheck(problems) : problems.length ? `앞 문서와 다른 곳: ${problems.join(" ")} 부탁하지 않은 것이면 답에서 숨기지 마세요.` : "",
        "답에는 실제로 바꾼 곳만 씁니다.",
      ]
        .filter(Boolean)
        .join(" ");
    }
    // 문서 날짜가 주말이거나 기한이 이미 지났으면 답에서 짚게 결과에 싣는다(core/weekendFacts.js, 예전 후처리 weekend-note).
    const weekend = dateNotes({ message: request, texts: [content], now: ctx.now ? new Date(ctx.now) : undefined, zone: zoneOf(ctx) });
    const weekendLine = weekend ? ` 답에서 이 한 줄을 그대로 전하세요: ${weekend}` : "";
    // 다시 부르게 하는 말은 한 턴에 한 번만. 고친 뒤에도 또 부르라고 하면 끝나지 않는다.
    if (!ctx.turnFacts?.slipTold) guide.push(OWN_SLIP);
    if (ctx.turnFacts) Object.assign(ctx.turnFacts, { slipTold: true, docNow: { title, content } });
    // 내보내는 카드에만 옮긴다. 들고 있는 판(docNow)은 앞 이름 그대로라 이 턴에 이어 고쳐도 같은 문서로 알아본다.
    const card = edited ? revaluedTitle({ title, content }, ctx.priorDoc.content) : { title, content };
    // 앞 문서를 고친 초안은 카드에 '새 작성'이 아니라 '다듬기'로 보이게 한다(2026-12-12 실측).
    const writeMode = edited ? "refine" : "create";
    ctx.deps?.onStepChange?.({ step: "write_document", needsModel: false, before: { draft: String(rawArgs.content || "") }, after: { draft: content } }); // 측정에서만
    // 줄인 턴에는 앞 글자 수를 함께 알린다. 돌려보낸 첫 글의 글자 수를 마지막 글의 것으로 전했다(2026-12-27 teacher 20차).
    const was = ctx.priorDoc?.content && asksShorter(request) ? ` 앞 문서는 ${ctx.priorDoc.content.length.toLocaleString("ko-KR")}자였습니다. 글자 수는 이 두 값으로만 전하세요.` : "";
    return {
      summary: `「${card.title}」 문서를 ${content.length.toLocaleString("ko-KR")}자로 작성했습니다.${was} 사용자는 미리보기와 PDF·마크다운 받기를 봅니다.${placed !== plain ? " 자리를 채울 값이 없는 칸은 「(기입 필요)」로 적고, 다 쓴 문장 끝의 「(추후 안내)」는 뺐습니다. 답에서 「(추후 안내)」로 두었다고 하지 마세요." : ""}${trimmed.length ? ` 모르는 값뿐인 표 열(${trimmed.join(", ")})은 뺐습니다. 답에서 그 열을 적었다고 하지 마세요.` : ""}${designFact(ctx, content)}${editNote ? ` ${editNote}` : ""}${weekendLine}`,
      ...(guide.length ? { guide: guide.join(" ") } : {}),
      display: readLine(`「${card.title}」 ${content.length.toLocaleString("ko-KR")}자 작성`, "read.docWritten", { title: card.title, chars: content.length.toLocaleString("ko-KR") }),
      draft: { kind: "document", ...card, docType: "general", writeMode, ...(edited && card.title !== ctx.priorDoc.title ? { revises: ctx.priorDoc.title } : {}) },
    };
  },
});
