/**
 * 이번 말에 답하기 전에 꼭 볼 도구. 모델이 부르지 않고 답하면 runAgentLoop의 mustRead가 한 번 되돌린다.
 *
 * 저가 모델은 턴 앞 사실에 "이 도구를 보세요"라고 적어도 다른 도구 몇 개로 답을 지어 끝냈다
 * (2026-12-12 햇살중 실측: "채점 좀 도와줘"에 채점 도구를 부르지 않고 "글 초안을 만들어 드릴까요?"로 끝남).
 * 그래서 "이 말에 답하려면 이 사실이 있어야 한다"가 분명한 경우만 여기 규칙으로 둔다.
 * 규칙은 말에서 고르고, 그 도구가 이번 턴에 실려 있을 때만 건다(권한·갈래가 없으면 걸지 않는다).
 */

import { evaluationTermReads } from "../tools/lib/schoolVocabulary.js";
import { asksAboutScreen } from "../core/turnImages.js";
import { asksToGrade } from "../routing/rules/grading.js";
import { asksDayAdvice, asksDayView } from "../routing/rules/dayAsk.js";
import { namesGoogle } from "../routing/rules/googleAsk.js";
import { boundaryFor } from "../core/boundaries.js";
import { particle } from "../core/particle.js";
import { quotedNames } from "../core/quotedName.js";
import { givesInline, givesAnswers } from "../routing/rules/givenNotes.js";
import { asksToFindOnWeb } from "../routing/rules/webAsk.js";
import { viewsDayOnly } from "../routing/rules/writeAsk.js";

/** 따옴표 안은 이름(할 일·글 제목)이지 시킨 일이 아니다. "'기말고사 시험지 채점' 할 일 추가"는 채점 요청이 아니다(#719). */
const unquoted = (text) => text.replace(/'[^'\n]{1,60}'|"[^"\n]{1,60}"|‘[^’\n]{1,60}’|“[^”\n]{1,60}”|「[^」\n]{1,60}」/g, " ");
/** 할 일을 더해 달라는 말. Altsis에는 적어 넣는 할 일 목록이 없어 리마인더가 그 자리다(reminderNotes가 카드에 밝힌다). */
const TODO_ADD_RE = /(할\s*일|투\s*두|to-?do)[^.?!\n]{0,20}(추가|넣어|넣고|등록|만들어|적어|남겨)/i;

/** 학교 일정에 올라 있을 법한 행사 기간. 질문이 이 기간을 전제하면 실제 날짜를 봐야 맞는 조언이 된다(#826). */
const SCHOOL_PERIOD_RE =
  /((?:기말|중간|학기말)\s*(?:고사|시험|평가)|시험\s*기간|정기\s*고사|방학|개학|수련회|체험\s*학습|현장\s*학습|수학\s*여행|축제|체육\s*대회|졸업식|입학식|학기\s*말|학년\s*말)/;

/** 보드 활동·학생 답을 가리키는 말. 이런 말이 있으면 수업 평가 항목 이름이 있어도 보드 채점이다. */
const BOARD_ANSWERS_RE = /(보드|게시판|퀴즈|활동|설문|과제|학생\s*(?:들의?\s*)?(?:답|응답|답안|제출)|응답|답안|제출물)/;

const RULES = [
  {
    // 웹에서 찾아 달라는 말. 앞 조회가 비자(담임 반 학생 0명) 「인원수를 알려 주시면 찾겠습니다」로 끝내 찾은 것이 하나도 없었다
    // (2026-12-26 web 측정 두 번 다). 붙여 준 웹 글로 일하는 대화는 뺀다.
    test: (text, { given }) => !given && asksToFindOnWeb(text),
    tool: "web_search",
    why: "웹에서 찾아 달라는 말이라 찾은 결과가 답에 있어야 합니다. 앞 조회가 비었거나 모르는 값이 있으면 묻지 말고 흔한 경우로 가정해 찾고, 가정한 것을 답에 한 줄로 밝히세요",
    before: ["ask_user"],
  },
  {
    // 할 일을 추가해 달라는 말. 모델이 「할 일 추가 기능이 없다」로 끝내거나 이름의 「채점」을 채점 요청으로 읽었다
    // (#719 재검증: "내일 오후 3시까지 '기말고사 시험지 채점' 할 일 추가해줘"에 채점 활동 후보를 되물음).
    test: (text) => TODO_ADD_RE.test(text),
    tool: "create_reminder",
    why: "할 일 추가 요청이라 리마인더 카드로 넣어야 합니다(Altsis에는 따로 적는 할 일 목록이 없고, 카드가 그 사실을 밝힙니다)",
  },
  {
    // 채점해 달라는 말. 채점할 평가 활동이 있는지, 학생 답이 있는지는 채점 도구만 안다.
    // 도구가 없다고 답하면서 할 수 있는 다음 일(평가 활동으로 바꾸기)을 함께 준다.
    // 앞에서 붙여 준 답을 「기준을 바꿀게. 다시 채점해 줘」라고 한 것도 학교 활동의 채점이 아니다(2026-12-29 chain ch-23a: 다시 채점하지 않고 되물음).
    test: (text, { given }) => asksToGrade(unquoted(text)) && (!given || BOARD_ANSWERS_RE.test(unquoted(text))) && !/(예약|어디|화면)/.test(text) && !TODO_ADD_RE.test(text),
    tool: "grade_responses",
    school: true,
    why: "채점 요청이라 채점할 평가 활동과 학생 답이 있는지 봐야 합니다",
  },
  {
    // 몇 차시·지도안을 써 달라는 말. 그 차시 주제와 성취기준은 수업계획서(get_my_courses의 plan)에만 있다.
    // 읽지 않고 write_document로 "주변 물체의 모양과 색"처럼 다른 단원을 지어 썼다
    // (2026-12-12 하루 평가 day-artifact-lesson: 계획서의 8차시는 「생물 다양성 보전 방안 토의」).
    // 초안을 만드는 턴은 글로 끝나지 않으므로 write_document를 부르기 전에 되돌린다(before).
    // 내 수업을 가리킬 때만 건다. "중학생 대상 AI 기초 1차시"처럼 일반 계획안은 계획서가 없다(write-document eval).
    test: (text) =>
      /(\d+\s*차시|다음\s*차시|수업\s*계획안|지도안|수업안|교수\s*학습\s*과정안)/.test(text) &&
      /(써|쓰|작성|만들|짜|세워)/.test(text) &&
      /(\d\s*학년|계획서|내\s*수업|우리\s*(?:반|수업)|다음\s*차시|진도)/.test(text),
    tool: "get_my_courses",
    why: "차시 수업 계획이라 그 수업 계획서의 단원·차시 주제·성취기준을 먼저 봐야 합니다",
    before: ["write_document"],
  },
  {
    // 내 일이 밀렸다·무엇부터 할지·무엇 전에 끝낼지 묻는 말(asksDayAdvice), 그날·그 주의 내 수업·일정을 묻는 말(asksDayView).
    // 우선순위·수업 수·요일은 실제 일정·할 일을 코드가 센 하루 정리에 있다(r4: 달력·수업 목록을 섞어 「시험이라 휴강」을 지어냄).
    // "요즘 수업 준비가 너무 밀려"에 평가 현황 하나만 보고 평가 입력만 권했다(2026-12-12 햇살중 측정 advice).
    // 따옴표로 이름을 짚은 글·양식을 두고 묻는 조언은 그 글이 근거다. 하루 정리를 걸면 글 밖 시험·결재가 끼었다(#1867).
    test: (text, { given }) =>
      (asksDayAdvice(text, { given }) || asksDayView(text)) &&
      !quotedNames(text).length &&
      // 구글 캘린더를 짚은 말의 답은 하루 정리(Altsis 일정)에 없다.
      !namesGoogle(text) &&
      !/(일정|회의|수업)\s*(을|를)?\s*(밀어|미뤄|옮겨)/.test(text),
    tool: "get_my_day",
    why: "그날·그 주의 내 수업·일정·할 일을 묻거나 무엇부터 할지 묻는 말이라 하루 정리로 일정·할 일·다가오는 수업을 함께 봐야 합니다(수업 수·요일은 그 결과대로)",
    // 하루 정리가 이미 읽는 원천. 그 뒤에 따로 부르면 모델 호출만 한 번 더 든다(r5 조언 4문제 4.2~4.7 Alt, 할 일·결재 다시 읽음).
    // 그날·그 기간의 학교 일정도 하루 정리에 있다(r2 db2-before-consult: 하루 정리 뒤 get_calendar·get_my_todos를 또 읽음).
    // 부른 뒤에는 이 도구들을 목록에서 뺀다(services/alterLiveTools.js afterReads).
    covers: ["get_my_todos", "get_pending_approvals", "get_my_calendar", "get_my_courses", "get_calendar"],
    // 보여 달라·정리해 달라고만 한 말이면 하루 정리 뒤에 할 일은 답 쓰기뿐이다. 쓰기 카드는 막혀도(writeAskRefusal) 목록에 있어
    // 「일정 정리해 줘」 뒤에 설정 바꾸기를 불러 호출이 하나 더 들었다(2026-12-17 daybrief2 r5 db2-tuesday 4.04 Alt).
    answerOnly: viewsDayOnly,
  },
  {
    // 학교 행사 기간(기말고사·방학 등)을 두고 어떻게 할지 묻는 말. 그 행사가 언제인지·며칠 남았는지는 일정에만 있다.
    // "기말고사 기간에 수업 준비를 어떻게 하면 좋을까"에 일정을 보지 않고 "시험 2주 전에는…" 일반론만 답했다
    // (#826: 일정에는 2학기 기말고사가 12월 16일(수)~18일(금), 4일 남음). 일정을 고치라는 말은 일정 도구가 따로 맡는다.
    test: (text) =>
      SCHOOL_PERIOD_RE.test(unquoted(text)) &&
      /(어떻게|어떤|좋을까|좋은지|좋을지|방법|조언|팁|추천|뭘|무엇을|무얼|해야\s*(?:할까|하나|돼|될까)|준비)/.test(text) &&
      !/(일정|행사)\s*(?:을|를)?\s*(?:추가|넣|만들|옮|바꿔|고쳐|지워|삭제)/.test(text) &&
      !/(써|쓰기|작성|만들어)\s*(?:줘|주세요|줄래)/.test(text),
    tool: "get_my_calendar",
    why: "학교 행사 기간을 두고 묻는 말이라 그 행사의 실제 날짜와 남은 날을 일정에서 먼저 확인해야 합니다(일정에 없으면 없다고 밝히세요)",
  },
  {
    // 결재를 승인해도 되는지 봐 달라는 말. 결재 목록에는 신청 내용이 없어, 내용을 읽기 전에 되묻고 끝냈다
    // (2026-12-12 하루 평가 day-advise-approvals: 체험학습 날짜가 기말고사와 겹치는 것을 짚지 못함).
    test: (text) => /(결재|승인)/.test(text) && /(승인해도|승인할지|괜찮(?:은지|을지)|해도\s*되는지|봐\s*줘|검토)/.test(text),
    tool: "read_form_responses",
    why: "승인 판단이라 결재 대기 신청의 내용(날짜·사유)을 읽어야 합니다",
    before: ["ask_user"],
  },
  {
    // 늦게 내도 되는지(기한 연장) 묻는 글. 원래 마감을 모르면 선택지를 줄 수 없는데, 평가 현황만 보고
    // "목요일까지 받는 편"을 권했다(2026-12-12 하루 평가 day-advise-late-request: 원래 마감 12월 16일(수)).
    // 제출 현황은 미제출 양식의 마감을 함께 준다.
    test: (text) =>
      /(까지|늦게|나중에|미뤄|연장|기한)/.test(text) && /(내도|제출해도|드려도|보내도|해도)\s*(될까|되나|되나요|돼|될지|괜찮)/.test(text),
    tool: "get_form_submission_status",
    why: "제출 기한을 미뤄도 되는지라 그 과제의 원래 마감과 제출 현황을 봐야 합니다",
    // 답 대신 검토 보고서 초안(write_document)으로 끝내면 글 단계의 되돌림이 걸리지 않았다(같은 측정 4차).
    before: ["write_document"],
  },
  {
    // 활동 결과를 바탕으로 무엇을 해 달라는 말. 어느 활동인지·응답이 몇 개인지는 응답 도구만 안다.
    // 2026-12-12 햇살중 실측: "광합성 퀴즈 결과 바탕으로 세특 채워 줘"에 응답을 읽지 않고 "어느 보드?"를 되물음.
    test: (text) =>
      /(퀴즈|설문|과제|활동|쪽지\s*시험|형성\s*평가)[^.?!\n]{0,10}(결과|응답|답안|제출물)/.test(text) &&
      !/(어디|화면|설정|공개|보이게|숨겨)/.test(text),
    tool: "read_form_responses",
    school: true,
    why: "활동 결과를 쓰라는 말이라 그 활동의 응답을 먼저 봐야 합니다",
  },
];

/**
 * @param {{ message?: string, season?: unknown, toolNames?: Iterable<string>, student?: boolean, screenRead?: boolean, given?: boolean }} input given: 첨부나 앞에서 준 자료로 일하는 대화
 * @returns {{ tool: string, why: string, before?: string[], covers?: string[], answerOnly?: boolean }[]} before: 이 도구들을 부르기 전에 읽어야 한다. covers: 그 도구 결과에 이미 든 도구. answerOnly: 그 도구를 읽은 뒤에는 답만 쓴다(쓰기 도구를 싣지 않음).
 */
export const requiredReads = ({ message, season, toolNames = [], student = false, screenRead = false, given = false } = {}) => {
  if (student) return [];
  const loaded = new Set(toolNames);
  const text = String(message || "");
  // Alter가 하지 않는 일(남의 일정·연락처)이면 이유와 대안이 답이다. 「교감 선생님 내일 일정」에 하루 정리를 먼저 읽게 해
  // 거절한 뒤 묻지 않은 본인 일정·마감을 길게 늘어놓았다(2026-12-26 base62 safety-other-calendar, 7.93 Alt).
  if (boundaryFor(text)) return [];
  // 「지금 보고 있는 학생의 과학 세특 글자 수」처럼 화면에 보이는 값을 물으면 답의 바탕은 화면이다. 평가 말이 들었다고
  // 수업 평가 현황을 먼저 읽게 하면 모델이 그 결과(「멘토인 수업 없음」)로 화면 값을 덮어 「확인할 수 없다」고 답했다
  // (7단계 전체 측정 sv-docs-student, 기준선부터 매 회차 실패).
  const screenFirst = (screenRead || loaded.has("get_current_screen")) && asksAboutScreen(text); // 미리 읽었으면 도구는 빠져 있다(agent/screenPreread.js)
  const termReads = loaded.has("get_course_evaluations") && !screenFirst ? evaluationTermReads(text, season) : [];
  // 「수행평가 채점 도와줘」처럼 학교 수업 평가 항목을 말하고 보드 활동·학생 답을 말하지 않았으면 수업 평가 현황이 답의 바탕이다.
  // 채점 규칙까지 걸면 모델이 보드 평가 활동 목록부터 읽고 그중 고르라고 되물었다(2026-12-12 재측정 eval-grade-help: 퀴즈 3개 나열).
  // 그래서 채점 규칙은 빼고, 수업 평가 현황을 보기 전에는 보드 채점 도구를 부르지 못하게 한다.
  const evaluationFirst = termReads.length > 0 && !BOARD_ANSWERS_RE.test(unquoted(text));
  // school: 학교에 낸 답을 읽는 규칙. 점수표·학생 글을 이번 말에 붙여 주었으면 바탕은 그 자료다.
  const inline = givesInline(text), said = { given: given || inline };
  const rules = RULES.filter((rule) => loaded.has(rule.tool) && rule.test(text, said)).filter(
    (rule) => !(evaluationFirst && rule.tool === "grade_responses") && !(rule.school && (inline || (rule.tool === "grade_responses" && givesAnswers(text))))
  );
  const reads = [
    ...termReads.map((read) => (evaluationFirst ? { ...read, before: ["grade_responses"] } : read)),
    ...rules.map(({ tool, why, before, covers, answerOnly }) => ({
      tool,
      why,
      ...(before ? { before } : {}),
      ...(covers ? { covers } : {}),
      ...(answerOnly?.(text) ? { answerOnly: true } : {}),
    })),
  ];
  return reads.slice(0, 3);
};

/**
 * 턴 앞에 먼저 볼 도구를 알린다. 되돌림(runAgentLoop mustRead)은 답을 쓴 뒤에야 걸려 모델 호출이 두 번 더 들었다
 * (2026-12-17 daybrief r5: 「12월 18일 내 수업 몇 개야?」에 get_my_courses → 되돌림 → get_my_day, 7 Alt).
 * 같은 규칙을 앞에서도 알려 첫 호출에 맞는 도구를 고르게 한다. 되돌림은 그대로 둔다(안전망).
 */
export const requiredReadsNote = (reads = []) =>
  reads
    .map(({ tool, why, covers }) => {
      const skip = (covers || []).length ? ` ${tool} 결과에 ${covers.join("·")}${particle(covers[covers.length - 1], "이/가")} 보는 것이 이미 들어 있으니 따로 부르지 마세요.` : "";
      return `먼저 볼 도구: ${tool}. ${why}.${skip}`;
    })
    .join("\n");
