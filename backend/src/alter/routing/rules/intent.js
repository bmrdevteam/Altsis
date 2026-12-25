/**
 * Narrow phrases that mean a draft skill, before the model is asked.
 * Submission and activity wording stay on the read tools.
 */

import { ownWords } from "../../core/stepPlan.js";
import { WORK_SKILLS, familiesOnPage, familyPatterns, saysWorkSkill } from "../../skills/work/index.js";

// Altsis의 "양식"(form-draft)은 관리자가 설계하는 시간표·강의계획서·출력 양식이다.
// 사람에게 이름·날짜 같은 답을 받는 신청서·설문은 보드 활동이다. "이름과 희망 날짜를 묻는 신청 양식"을
// form-draft로 보내면 기본값인 시간표 양식이 되어 시간표 선택 칸과 엉뚱한 문구가 붙었다(#756).
const ADMIN_FORM_WORD_RE =
  /(시간표|강의\s*계획서|수업\s*계획서|출력|성적|통지표|생활\s*기록|기록부|평가\s*결과|증명서|확인서|명렬표)/;
const COLLECTS_ANSWERS_RE =
  /(신청|설문|조사|접수|참가|참여|응답|투표|퀴즈|수요|희망|의견|질문|문항|(을|를|과|와)\s*(묻|받)|물어|묻는|받는|입력\s*받)/;

/** 답을 받는 양식(신청서·설문)을 새로 만들자는 말. 관리자 양식(시간표·출력 등)을 말하지 않았을 때만. */
export const isResponseFormRequest = (message) => {
  const text = String(message || "");
  return /양식|신청서|설문지|조사지/.test(text) && COLLECTS_ANSWERS_RE.test(text) && !ADMIN_FORM_WORD_RE.test(text);
};

// 「결재 시스템 양식을 작성해 줘」처럼 이미 있는 양식에 낼 글을 쓰는 말은 새 양식 설계가 아니다(#829). 「기록 양식」은 학생 기록
// 항목이다(skills/work/skills.js record 갈래, 활동 갈래와 같은 lookbehind). 가로채면 시간표 틀 미리보기가 됐다(#1159 49R).
const formIntent = (text) =>
  !isFilingRequest(text) &&
  ((/(시간표|강의계획서|출력)\s*양식/.test(text) && /(만들|작성|초안|다듬)/.test(text)) ||
    (/(?<!기록\s*)양식\s*(초안|을|를)?\s*(만들|작성|다듬)/.test(text) &&
      !/활동|미제출|제출/.test(text) &&
      !isResponseFormRequest(text)));

// 학교 데이터 차트는 실제 숫자를 먼저 찾아야 한다. 바로 그림으로 넘기면 숫자를 지어낸다.
const DATA_CHART_RE = /(차트|그래프|도표)/;
const SCHOOL_DATA_RE =
  /(학생\s*수|인원|명수|성적|점수|평균|출석|결석|통계|현황|분포|비율|학년별|반별|과목별|수업별|강의별|수강|등록|제출)/;

export const isDataChartRequest = (message) => {
  const text = String(message || "");
  return DATA_CHART_RE.test(text) && SCHOOL_DATA_RE.test(text);
};

const imageIntent = (text) =>
  /(그림|차트|일러스트|이미지)/.test(text) &&
  /(만들|그려|생성)/.test(text) &&
  !WRITING_RE.test(text) &&
  !isDataChartRequest(text);

// 수업 평가 글(세특·멘토평가 등) 초안. "세특 초안 만들어 줘"에 "평가"가 없어 채점 스킬로 갔다(2026-12-11 하루 평가).
// "평가계획·평가 방법·평가 기준"은 강의계획서 항목이라 평가 글 초안이 아니다(#807).
const COURSE_EVAL_RE = /(평가(?!\s*(계획|방법|기준|비율|요소|일정))|세특|세부\s*능력|특기\s*사항)/;
export const isCourseEvaluationDraft = (message) => {
  const text = String(message || "");
  return COURSE_EVAL_RE.test(text) && /(초안|작성|써\s*(줘|주))/.test(text) && !/채점/.test(text);
};

// 학생이 낸 활동 결과를 근거로 수업 평가 글을 쓰라는 말. "활동 결과로 세특 초안 써 줘"가 "활동"+"초안"이라
// 새 활동 양식 초안(activity-draft)으로 갔다. 평가 초안 실행기가 그 수업 보드 활동 결과를 근거로 읽는다
// (services/courseActivityEvidence.js).
const ACTIVITY_EVIDENCE_RE = /(활동|퀴즈|과제|응답|제출)\s*(의\s*)?(결과|기록|점수|성적|내용)|(활동|퀴즈|과제)(을|를)?\s*(바탕|근거|토대|참고)/;
const SEUTEUK_RE = /(세특|세부\s*능력|특기\s*사항|행특|멘토\s*(평가|의견)|평가\s*(글|의견|문구))/;
export const isEvaluationFromActivity = (message) => {
  const text = String(message || "");
  return ACTIVITY_EVIDENCE_RE.test(text) && SEUTEUK_RE.test(text) && /(초안|작성|써|쓰)/.test(text) && !/채점/.test(text);
};

// 「공지를 게시판에 써 줘」는 보드 글쓰기다. 문서 초안으로 넘기면 게시판을 다시 고르고 새 글 화면으로 옮겨
// 손으로 저장해야 했다(#844). 모델이 보드 글 도구(확인 카드)로 하게 규칙으로 넘기지 않는다.
const BOARD_POST_RE = /(게시판|보드|게시글|게시물)|게시\s*(해|하|할)/;
const POST_VERB_RE = /(써|쓰|작성|올려|올리|게시|공지)/;

/** 보드(게시판)에 글을 써 달라는 말. 문서 초안이 아니라 보드 글쓰기(write_post)다(#844 #849). */
export const postsToBoard = (message) => {
  const text = String(message || "");
  return BOARD_POST_RE.test(text) && POST_VERB_RE.test(text);
};

const draftIntent = (text) => {
  // 낼 양식의 응답(기안·신청서)을 쓰는 말. 「이 활동에 기안 써 줘」도 활동 초안이 아니다(#829).
  // 응답 화면이 아니면 문맥 단계(formResponseDraftTarget)가 그 화면 바로가기로 잇게 한다.
  if (writesFiling(text)) return "form-response-draft";
  if (isEvaluationFromActivity(text)) return "evaluation-draft";
  if (/활동/.test(text) && /(초안|작성|다듬|양식|만들)/.test(text) && !/(미제출|제출\s*현황)/.test(text)) {
    return "activity-draft";
  }
  if (/강의계획서/.test(text) && /(초안|작성)/.test(text)) return "syllabus-draft";
  if (isCourseEvaluationDraft(text)) return "evaluation-draft";
  if (/기록/.test(text) && /(초안|작성)/.test(text)) return "archive-draft";
  if (BOARD_POST_RE.test(text) || /\bhtml\b/i.test(text)) return null; // HTML 문서는 에이전트의 웹 앱 도구(#2147 74R)
  if (/(공지|회의록|매뉴얼)/.test(text) && /(초안|작성|써)/.test(text)) return "document-draft";
  if (/문서/.test(text) && /(점검|검토|리뷰)/.test(text)) return "document-review";
  if (/문서/.test(text) && /(초안|작성|다듬)/.test(text)) return "document-draft";
  // 낼 양식의 응답(기안·신청서)을 쓰는 말. 응답 화면이 아니면 문맥 단계가 그 화면 바로가기로 잇게 한다.
  if (/응답/.test(text) && /(초안|작성|다듬)/.test(text)) return "form-response-draft";
  if (/채점\s*(초안|해\s*줘)/.test(text) && !/예약/.test(text)) return "assessment-grade";
  return null;
};

/** "조퇴 기안 써 줘"·「이 양식에 응답을 제출해 줘」(#1195)처럼 이미 있는 양식에 낼 글을 쓰는 요청이다. 새 양식을 만들라는 말은 아니다. */
export const isFilingRequest = (message) => {
  const text = String(message || "");
  if (/(양식|서식|활동|설문|퀴즈|보드|게시판)\s*(을|를)?\s*(새로\s*)?(만들|설계|디자인)/.test(text)) return false;
  return /(기안|신청서|결재|조퇴|결석|외출|조퇴서|사유서|체험학습|결석계|응답\s*(을|를)?\s*제출)/.test(text) && /(작성|써|쓰|올려|제출|만들|부탁|준비|내\s*(려|고|야|줘|주))/.test(text);
};

/**
 * 낼 양식의 글을 지금 써 달라는 말(규칙으로 응답 초안에 넘기는 기준). isFilingRequest보다 좁다:
 * 「결재 제출 현황」「결석계 안 낸 학생」처럼 결재·결석 낱말과 제출이 함께 나오는 읽기 요청은 넘기지 않는다.
 */
export const writesFiling = (message) => {
  const text = String(message || "");
  return (
    isFilingRequest(text) &&
    /(작성|써|쓰|초안|올려|만들|부탁|준비)/.test(text) &&
    !/(현황|목록|명단|몇\s*(명|건|개)|누가|누구|안\s*(낸|쓴|한)|미제출|승인|반려|알려)/.test(text)
  );
};

/**
 * 질문·되묻기·불만은 규칙으로 스킬을 고르지 않고 모델에 넘긴다.
 * "왜 시를 써달라는데 이미지를 생성하죠?"가 이미지 생성 카드로, "어디에 문서를 넣었나요?"가 문서 초안으로
 * 바로 넘어갔다(2026-12-10 사용 테스트). 이런 말은 대화 맥락을 봐야 답할 수 있다.
 */
const QUESTION_RE =
  /[?？]|(^|\s)(왜|어디|언제|무슨|어떤|어떻게|어째서|뭐야|뭔가요)(\s|$|에|서|를|가)|(나요|까요|죠|니|냐|가요|는지|던가)\s*[.!]?\s*$/;
const COMPLAINT_RE = /(왜|아니라|말고|잘못|이상해|엉뚱|안\s*돼|안\s*되)/;

export const isQuestionOrComplaint = (message) => {
  const text = String(message || "").trim();
  return QUESTION_RE.test(text) || COMPLAINT_RE.test(text);
};

/** 시·글·에세이처럼 글을 써 달라는 요청. 이미지 생성으로 넘기지 않는다. */
const WRITING_RE = /(시|동시|글|에세이|편지|소설|문장|가사|축사|인사말)\s*(를|을|한\s*편)?\s*(써|작성|지어)/;

/**
 * "위 내용을 이미지로 그려 줘"처럼 앞 대화를 가리키는 말. 규칙으로 바로 넘기면 그 한 문장만 그림 설명이 되어
 * 앞 문서와 상관없는 그림이 나온다(2026-12-10 사용 테스트). 대화 기록을 보는 모델에 넘긴다.
 */
// 「아까 만든 문서 초안 두 개」처럼 사이에 만든·쓴이 끼어도 앞의 것을 가리킨다(#850).
const PRIOR_REF_RE =
  /((위|앞|방금|이전|아까|그|이|해당)\s*(의\s*)?((만든|쓴|작성한|받은|올린|준|보낸)\s*)?(내용|문서|글|자료|결과|것|거|걸|초안|계획|안내문|통신문))|((아까|방금|앞서|이전에|전에|먼저)\s*(만든|쓴|작성한|받은))|이걸|그걸|이것을|그것을|위에서|앞에서/;

export const refersToPriorContent = (message) => PRIOR_REF_RE.test(String(message || ""));

/** 사용자가 이번 말에서 새 그림을 만들어 달라고 했는가. 첨부 이미지만 올린 말은 아니다. */
export const wantsNewImage = (message) => {
  const text = String(message || "").replace(/\[첨부:[^\]]*\]/g, " ");
  return (
    /(그림|차트|일러스트|이미지|포스터|인포그래픽|도식|삽화|그래프)/.test(text) &&
    /(만들|그려|그리|생성|시각화|표현)/.test(text) &&
    !WRITING_RE.test(text)
  );
};

/**
 * 이번 말이 글을 새로 쓰거나 고쳐 달라는 말인가. "이거 PDF로도 받을 수 있어?"처럼 이미 만든 글에 대해
 * 묻는 말은 아니다. 묻는 말에 문서를 다시 쓰면 발행일이 바뀌는 등 앞 초안이 망가진다(2026-12-11 실측).
 */
const WRITE_VERB_RE =
  /(써|쓰|작성|만들|고쳐|고치|바꿔|바꾸|줄여|줄이|늘려|늘리|다듬|추가|넣어|빼|수정|정리|요약|번역|다시)|\b(write|draft|rewrite|revise|shorten|edit|make|create|translate|add|remove|fix|turn)\b/i;

export const asksToWrite = (message) => WRITE_VERB_RE.test(String(message || ""));

// 학교 데이터를 저장·보내기·만들기·고치라는 동사(tools/lib/externalGuard.js). 「알려 줘」·「요약해 줘」는 넣지 않는다.
export const CHANGE_VERB_RE =
  /(만들|고쳐|고치|바꿔|바꾸|추가|수정|올려|올리|등록|저장|적어|보내|전송|넣|잡아|잡기|잡고|예약|기록|남겨|남기|지워|삭제|취소|옮겨|변경|연장|미뤄|당겨|공지|답장|댓글|달아|공유|초대|채점|승인|반려|기억|설정|켜|꺼|걸어|맞춰|초기화|비워|비우|없애|개설|복제|복사해|교체|되돌|닫아|고정해|고정\S{0,2}\s*풀|해제|게시해|허용|막아|막도록|열어|열도록|예외\S{0,2}\s*풀|덧붙|이어\s*써|완료\S{0,2}\s*(?:표시|처리))|\b(create|add|fix|edit|make|save|post|send|share|schedule|book|delete|cancel|record|remember|update|set|approve)\b/i;

/** 이번 말이 무언가를 쓰거나 저장·보내기·바꾸기를 시키는가. */
export const asksToChange = (message) => asksToWrite(message) || CHANGE_VERB_RE.test(String(message || ""));

/** 글을 쓰라는 말 없이 묻기만 하는 말. 문서 도구를 부르지 않고 답한다. */
export const isQuestionWithoutWriting = (message) => {
  const text = String(message || "").trim();
  return Boolean(text) && QUESTION_RE.test(text) && !asksToWrite(text);
};

/** 요청이 문서 종류를 말하는가(안내문·가정통신문·회의록 같은 문서로 만들어 달라는 뜻). */
const DOC_KIND_RE =
  /(문서|안내문|안내\s*글|가정\s*통신|통신문|공지|회의록|협의록|계획안|계획서|지도안|보고서|신청서|공문|notice|letter|newsletter|report|minutes|lesson\s*plan|handout)/i;
export const namesDocumentKind = (message) => DOC_KIND_RE.test(String(message || ""));

/**
 * 초안 하나 말고 실행할 일(일정 넣기 등)이 함께 들어 있는 요청. 규칙으로 초안 스킬에 넘기면 초안 하나만 만들고
 * 나머지 일은 사라진다(#730: 상담 일정 3건 + 공지 초안 → 문서 카드 하나만 나오고 일정은 없음).
 * 이런 말은 모델이 할 일을 나눠 일정은 일정 도구로, 글은 글 도구로 하게 넘긴다.
 * 일정은 시각·날짜와 일정 말이 함께 있을 때만 본다("내일까지 공지 초안"처럼 기한만 말한 요청은 그대로 초안이다).
 */
const TIME_SLOT_RE = /\d{1,2}\s*[:：]\s*\d{2}|\d{1,2}\s*시(\s*\d{1,2}\s*분|\s*반)?\s*(부터|~|-|에|까지)|\d{1,2}\s*월\s*\d{1,2}\s*일\s*\(?[월화수목금토일]?\)?\s*(오전|오후)?\s*\d/;
const SCHEDULE_WORK_RE = /(일정|캘린더|달력|상담|면담|회의|미팅|약속|모임|행사)\s*(을|를|도|으로|로|에)?\s*(잡|추가|넣|등록|만들|생성)|(잡아|추가해|넣어|등록해)\s*(줘|주세요|주고|주십|줄래)/;
export const bundlesScheduleWork = (message) => {
  const text = String(message || "");
  // 「내일 점검 일정을 만들고 게시판에 공지를 써 줘」처럼 일정을 만드는 말이 있으면 시각이 없어도 일이 둘이다(#849).
  if (SCHEDULE_WORK_RE.test(text) && namesDocumentKind(text)) return true;
  if (!TIME_SLOT_RE.test(text)) return false;
  return SCHEDULE_WORK_RE.test(text) || /(일정|상담|면담|회의|미팅|약속)/.test(text) && /(\n|그리고|또|및|함께|같이|도\s)/.test(text);
};

/**
 * 이미 있는 것을 알려 달라·보여 달라는 말. 「문서 초안 두 개의 제목과 본문을 다시 알려줘」의 「초안」만 보고
 * 문서 초안을 새로 만들면 자리표시 초안이 생기고 앞 초안은 없다고 답했다(#850).
 */
const SHOW_RE = /(알려|보여|읽어|말해|찾아)\s*(줘|주|달|줄)/;
// 만들기·바꾸기를 시키는 꼴(「추가된」은 아님). 확인 카드 막기(writeAsk.js)도 이것 하나로 본다(#2332 「일정 잡고 …보여줘」).
const MAKE_VERB_RE = /(만들|작성\s*[해하]|[써쓰]\s*(줘|주|고|서)|다듬|고쳐|새로|(추가|등록|생성|저장|삭제|게시|개설|복사|복제)\s*[해하]|넣[어고]|잡[아고]|올려|올리고|보내\s*(줘|주|고)|바꿔|바꾸고|옮겨|지워|지우고)/;
export const asksToShowOnly = (message) => SHOW_RE.test(String(message || "")) && !MAKE_VERB_RE.test(String(message || ""));

/**
 * 묻기만 하는 말: 질문이거나 알려·보여 달라는 말이고, 쓰기·저장·보내기·바꾸기를 시키지 않는다.
 * 「이 표에서 점수가 가장 높은 학생은?」 같은 말. 이런 턴에는 화면이 가진 쓰기 갈래를 미리 싣지 않는다(boardWorkFamilies).
 */
export const asksOnly = (message) => {
  const text = String(message || "").trim();
  return Boolean(text) && (isQuestionWithoutWriting(text) || asksToShowOnly(text)) && !asksToChange(text);
};

/**
 * 요청에서 사용자가 불러 준 글(제목·본문 값, 따옴표 안)을 뺀 부분. 무엇을 해 달라는지는 이 부분으로만 고른다.
 * 「문서 초안 만들어줘. 제목은 내일 점검 일정 안내, 본문은 …점검 예정입니다」가 값 속 「점검」 때문에
 * 문서 점검으로 넘어가 초안을 만들지 못했다(#858).
 * 제목 값은 쉼표·마침표·줄바꿈·「(이)라고」·「(으)로」 앞까지, 본문·내용 값은 줄바꿈·「(이)라고」·「(으)로 (해|써|…)」 앞이나 끝까지 뺀다.
 */
const QUOTED_RE = /'[^'\n]{1,200}'|"[^"\n]{1,200}"|‘[^’\n]{1,200}’|“[^”\n]{1,200}”|「[^」\n]{1,200}」|『[^』\n]{1,200}』/g;
const TITLE_VALUE_RE = /(제목|이름)\s*(?:은|는|을|를|:|：)\s*.*?(?=\s*(?:[,，.。\n]|(?:이)?라고|(?:으)?로\s|$))/g;
const BODY_VALUE_RE = /(본문|내용|문구)\s*(?:은|는|을|를|:|：)\s*[\s\S]*?(?=\s*(?:\n|(?:이)?라고|(?:으)?로\s*(?:해|써|작성|만들|넣|바꿔|바꾸|고쳐|고치|수정|변경|교체)|$))/g;
export const requestPart = (message) =>
  String(message || "")
    .replace(QUOTED_RE, " ")
    .replace(BODY_VALUE_RE, "$1")
    .replace(TITLE_VALUE_RE, "$1")
    .replace(/[ \t]+/g, " ")
    .trim();

export const matchDispatchIntent = (message) => {
  const text = requestPart(String(message || "").trim()) || String(message || "").trim();
  if (!text) return null;
  if (isQuestionOrComplaint(text)) return null;
  if (refersToPriorContent(text)) return null;
  if (asksToShowOnly(text)) return null;
  if (bundlesScheduleWork(text)) return null;
  // 무엇을 만들지는 사용자의 요청 줄에서만 고른다. 붙여 넣은 자료의 낱말은 요청이 아니다
  // (2026-12-26: 세특 메모 속 「친구 질문에 그림 그려서 설명」이 이미지 생성 카드가 됐다). 거르는 규칙은 위에서 전체를 본다.
  for (const asked of askLines(message)) {
    if (formIntent(asked)) return "form-draft";
    if (imageIntent(asked)) return "generate_image";
    const draft = draftIntent(asked);
    if (draft) return draft;
  }
  return null;
};

/** 요청이 적히는 자리: 첫 줄(붙여 넣은 부분을 뺀 말)과, 자료를 먼저 적고 끝에 시킨 마지막 줄. 목록 줄은 자료다. */
const askLines = (message) => {
  const last = String(message || "").trim().split("\n").pop().trim();
  return [ownWords({ userMessage: String(message || "").trim() }), ...(/^([-*•·]|\d+[.)])\s/.test(last) ? [] : [last])].map((one) => requestPart(one)).filter(Boolean);
};

const OPEN_CHIPS = new Set(["", "chat", "agent"]);

/** A locked chip for another skill does not switch. */
export const dispatchSkillForMessage = (message, chip) => {
  const intent = matchDispatchIntent(message);
  if (!intent) return null;
  const chipId = String(chip?.id || "");
  if (chipId && !OPEN_CHIPS.has(chipId) && chipId !== intent) return null;
  return intent;
};

/**
 * 보드·활동 일인가, 그중 어느 갈래인가. 보드 쓰기 도구는 스키마가 커서 그 갈래 턴에만 싣는다.
 * 보드 도구가 늘 때마다 모든 보드 턴이 함께 무거워지지 않게 갈래로 나눈다(2026-12-12):
 *  - form: 활동(양식) 만들기·고치기·응답 읽기
 *  - board: 보드 자체(만들기·이름·구성원·글쓴이)와 보드 글
 *  - approval: 결재 승인·반려
 * 지금 말이나 앞의 사용자 말 몇 개로 고르고, 지금 화면이 가진 갈래를 더한다(보드·활동 화면은 활동·보드·결재, 캘린더 화면은 일정).
 *  - schedule: 일정 만들기·고치기·지우기(보드 일은 아니지만 같은 방식으로 싣는다)
 * 넓게 잡는다(놓치면 할 수 있는 일을 못 한다고 답한다).
 * 갈래 정의(낱말·화면·흐름·못 하는 일)는 업무 스킬 skills/work/skills.js 한 곳에 있다.
 * 화면이 가진 갈래는 그 화면의 일만이다(2026-12-12): 보드 화면이 평가·학생 기록 저장까지 늘 실으면
 * 쓰기 도구가 하나 늘 때마다 모든 보드 턴이 무거워진다. 다른 갈래는 말에 나올 때 연다.
 */
export const BOARD_WORK_FAMILIES = familyPatterns();

/** 지금 화면이 가진 갈래(말하지 않아도 싣는다). */
export const pageWorkFamilies = (pageContext) => familiesOnPage(pageContext);

/** @returns {string[]} 이 턴의 보드 일 갈래(없으면 빈 배열) */
export const boardWorkFamilies = ({ message, history, pageContext } = {}) => {
  // 화면이 가진 갈래는 그 화면에서 일을 시킬 때만 미리 싣는다. 보드·활동 화면의 쓰기 도구는 스키마가 커서(보통 턴의 약 3배)
  // 「몇 명 냈어?」 같은 묻기만 하는 턴도 모델 호출마다 그만큼 무거웠다(7단계 측정: 화면 질문 3.9 Alt, 상한 3).
  // 묻다가 일을 시키게 되면 말한 갈래가 열리고, 말에 갈래 낱말이 없어도 open_work로 연다(agent/turnTools.js).
  const onPage = asksOnly(message) ? [] : pageWorkFamilies(pageContext);
  const said = Array.isArray(history)
    ? history.filter((row) => row?.role === "user").slice(-3).map((row) => String(row?.content || ""))
    : [];
  const texts = [String(message || ""), ...said];
  const says = (skill) => texts.some((text) => saysWorkSkill(skill, text, pageContext)); // 말은 지금 화면에서 읽는다(#1353 quietWhen)
  return WORK_SKILLS.filter((skill) => onPage.includes(skill.family) || says(skill)).map((skill) => skill.family);
};

/** 보드 갈래(활동·보드·결재) 일인가. 일정 갈래는 보드 일이 아니다. */
export const isBoardWork = (args = {}) => boardWorkFamilies(args).some((family) => family !== "schedule");

/** createAgentTools에 넘길 표시: boardWork(갈래가 하나라도 맞는지, 일정 포함)와 work(맞은 갈래). */
/** 묻기만 하는 턴에 화면 갈래 대신 싣는 읽기 갈래: 그 화면의 응답·글 읽기 도구만 싣는다(tools/lib/boardWork.js wantsBoardRead). */
export const pageReadFamilies = ({ message, pageContext } = {}) => (asksOnly(message) ? pageWorkFamilies(pageContext) : []);

export const workDeps = (work = [], reads = []) => ({ boardWork: work.length > 0, work, ...(reads.length ? { reads } : {}) });
export const boardWorkDeps = (args = {}) => workDeps(boardWorkFamilies(args));
