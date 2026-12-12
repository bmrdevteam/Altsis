/**
 * Narrow phrases that mean a draft skill, before the model is asked.
 * Submission and activity wording stay on the read tools.
 */

// Altsis의 "양식"(form-draft)은 관리자가 설계하는 시간표·강의계획서·출력 양식이다.
// 사람에게 이름·날짜 같은 답을 받는 신청서·설문은 보드 활동이다. "이름과 희망 날짜를 묻는 신청 양식"을
// form-draft로 보내면 기본값인 시간표 양식이 되어 시간표 선택 칸과 엉뚱한 문구가 붙었다(#756).
const ADMIN_FORM_WORD_RE =
  /(시간표|강의\s*계획서|수업\s*계획서|출력|성적|통지표|생활\s*기록|기록부|평가\s*결과|증명서|확인서|명렬표)/;
const COLLECTS_ANSWERS_RE =
  /(신청|설문|조사|접수|참가|참여|응답|투표|퀴즈|수요|희망|의견|(을|를|과|와)\s*(묻|받)|물어|묻는|받는|입력\s*받)/;

/** 답을 받는 양식(신청서·설문)을 새로 만들자는 말. 관리자 양식(시간표·출력 등)을 말하지 않았을 때만. */
export const isResponseFormRequest = (message) => {
  const text = String(message || "");
  return /양식|신청서|설문지|조사지/.test(text) && COLLECTS_ANSWERS_RE.test(text) && !ADMIN_FORM_WORD_RE.test(text);
};

const formIntent = (text) =>
  (/(시간표|강의계획서|출력)\s*양식/.test(text) && /(만들|작성|초안|다듬)/.test(text)) ||
  (/양식\s*(초안|을|를)?\s*(만들|작성|다듬)/.test(text) &&
    !/활동|미제출|제출/.test(text) &&
    !isResponseFormRequest(text));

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

const draftIntent = (text) => {
  if (isEvaluationFromActivity(text)) return "evaluation-draft";
  if (/활동/.test(text) && /(초안|작성|다듬|양식|만들)/.test(text) && !/(미제출|제출\s*현황)/.test(text)) {
    return "activity-draft";
  }
  if (/강의계획서/.test(text) && /(초안|작성)/.test(text)) return "syllabus-draft";
  if (isCourseEvaluationDraft(text)) return "evaluation-draft";
  if (/기록/.test(text) && /(초안|작성)/.test(text)) return "archive-draft";
  if (/(공지|회의록|매뉴얼)/.test(text) && /(초안|작성|써)/.test(text)) return "document-draft";
  if (/문서/.test(text) && /(점검|검토|리뷰)/.test(text)) return "document-review";
  if (/문서/.test(text) && /(초안|작성|다듬)/.test(text)) return "document-draft";
  if (/응답/.test(text) && /(초안|작성|다듬)/.test(text)) return "form-response-draft";
  if (/채점\s*(초안|해\s*줘)/.test(text) && !/예약/.test(text)) return "assessment-grade";
  return null;
};

/** "조퇴 기안 써 줘"처럼 이미 있는 양식에 낼 글을 쓰는 요청이다. 새 양식을 만들라는 말은 아니다. */
export const isFilingRequest = (message) => {
  const text = String(message || "");
  if (/(양식|서식)\s*(을|를)?\s*(새로\s*)?(만들|설계|디자인)/.test(text)) return false;
  return /(기안|신청서|결재|조퇴|결석|외출|조퇴서|사유서|체험학습|결석계)/.test(text) && /(작성|써|쓰|올려|제출|내\s*(려|고|야|줘|주))/.test(text);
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
const PRIOR_REF_RE =
  /((위|앞|방금|이전|아까|그|이|해당)\s*(의\s*)?(내용|문서|글|자료|결과|것|거|걸|초안|계획|안내문|통신문))|이걸|그걸|이것을|그것을|위에서|앞에서/;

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
  if (!TIME_SLOT_RE.test(text)) return false;
  return SCHEDULE_WORK_RE.test(text) || /(일정|상담|면담|회의|미팅|약속)/.test(text) && /(\n|그리고|또|및|함께|같이|도\s)/.test(text);
};

export const matchDispatchIntent = (message) => {
  const text = String(message || "").trim();
  if (!text) return null;
  if (isQuestionOrComplaint(text)) return null;
  if (refersToPriorContent(text)) return null;
  if (bundlesScheduleWork(text)) return null;
  if (formIntent(text)) return "form-draft";
  if (imageIntent(text)) return "generate_image";
  return draftIntent(text);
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
 * 화면이 가진 갈래는 그 화면의 일만이다(2026-12-12): 보드 화면이 평가·학생 기록 저장까지 늘 실으면
 * 쓰기 도구가 하나 늘 때마다 모든 보드 턴이 무거워진다. 다른 갈래는 말에 나올 때 연다.
 */
export const BOARD_WORK_FAMILIES = {
  // 보드는 활동이 담기는 그릇이라 "○○ 보드에 …"는 활동 일일 때가 많다. 활동 갈래도 함께 연다.
  form: /보드|게시판|활동|퀴즈|설문|문항|신청\s*(서|폼|받)|응답|양식|서식|구글\s*폼|폼|과제|투표|체크리스트|루브릭|채점|배점|미제출|안\s*낸|응답\s*요청/,
  // "내가 쓴 글 중에 안 읽은 거"가 보드 갈래에 안 들어 글 조회 도구 없이 '알 수 없다'고 답했다(2026-12-12 햇살중 측정).
  board: /보드|게시판|구성원|글쓴이|게시글|게시물|공지|안내문|댓글|글\s*(올|써|작성|읽|찾|봐|보여)|올라온|(올린|쓴|작성한|남긴)\s*글|조회\s*수|안\s*읽|읽(은|지\s*않은)\s*(사람|학생|거|글)/,
  approval: /결재|승인|반려/,
  // 수업 평가 칸 저장(save_course_evaluations). 이름은 보드 일이지만 "이 턴에 실을 쓰기 도구 갈래"라 함께 둔다.
  evaluation: /평가|세특|세부\s*능력|특기\s*사항|성취\s*(도|수준)|행특|멘토\s*의견/,
  // 학생 기록 칸 저장(save_student_records). 학교 기록 양식 항목 이름은 학교마다 달라 흔한 말만 본다.
  record: /학생\s*기록|생활\s*기록|생기부|행동\s*특성|행특|종합\s*의견|진로\s*(희망|기록)|상담\s*기록|봉사\s*(활동|기록)|기록\s*(에|칸|항목|초안|저장|넣)/,
  // 일정 쓰기(만들기·고치기·지우기). 2026-12-12 일정 도구가 여러 날·반복·알림·학교 일정을 받으며 커져 일정 말이 나온 턴에만 싣는다.
  // 놓치면 일정을 못 넣으므로 넓게 잡는다(더 실리는 값은 무게뿐이다).
  schedule:
    /일정|캘린더|달력|스케줄|약속|회의|미팅|상담|면담|모임|행사|수련회|여행|휴가|출장|연수|방학|예약|생일|생신|기념일|결혼식|병원|치과|진료|반복|매주|매일|매달|격주|리마인더|미리\s*알림|교시|점심|방과\s*후|시간표|오늘|내일|모레|글피|다음\s*(주|달)|이번\s*(주|달)|요일|\d+\s*시|\d+\s*월\s*\d+\s*일|\d+\s*일\s*(에|부터|까지)|오전|오후|저녁|아침|잡아|옮겨|미뤄|당겨/,
  // 강의계획서 세부 항목 저장(save_syllabus_info).
  syllabus: /강의\s*계획서|수업\s*계획서|학습\s*계획서|계획서\s*(에|칸|항목|초안|저장|넣|채)/,
  // 수업 운영(manage_course): 수강생 초대, 정원·강의실 바꾸기(#781 #782).
  // 폐강·새 수업 개설은 이 도구가 하지 않지만, 실어야 그 까닭과 갈 곳(notFor)이 턴 앞 사실로 붙는다(#797 #798).
  course: /수강생|수강\s*(정원|인원|신청|등록)|정원|초대|강의실|수업\S*\s*(에|으로|로)\s*\S*\s*(넣|추가|등록)|폐강|(수업|강좌)\S*\s*(삭제|개설)/,
};
const BOARD_PAGES = new Set(["board", "activity", "form-editor", "form-response", "sheet", "board-chat"]);
const BOARD_PAGE_FAMILIES = ["form", "board", "approval"];
// 수업 개설·수정 화면(syllabus-edit)은 강의계획서 갈래를 싣지 않는다. 그 화면은 고친 내용을 화면이 들고 있다가 저장 버튼으로
// 통째로 저장하므로, 화면 밖에서 따로 저장하면 화면 저장이 그것을 덮는다. 그 화면에서는 초안을 화면에 반영해 저장한다.
const PAGE_FAMILIES = { evaluation: ["evaluation"], archive: ["record"], calendar: ["schedule"], syllabus: ["syllabus", "course"] };

/** 지금 화면이 가진 갈래(말하지 않아도 싣는다). */
export const pageWorkFamilies = (pageContext) => {
  const page = pageContext && typeof pageContext === "object" ? pageContext : {};
  if (page.boardId || page.formId || BOARD_PAGES.has(String(page.pageType || ""))) return BOARD_PAGE_FAMILIES;
  const pageType = String(page.pageType || "");
  return Object.hasOwn(PAGE_FAMILIES, pageType) ? PAGE_FAMILIES[pageType] : [];
};

/** @returns {string[]} 이 턴의 보드 일 갈래(없으면 빈 배열) */
export const boardWorkFamilies = ({ message, history, pageContext } = {}) => {
  const all = Object.keys(BOARD_WORK_FAMILIES);
  const onPage = pageWorkFamilies(pageContext);
  const said = Array.isArray(history)
    ? history.filter((row) => row?.role === "user").slice(-3).map((row) => String(row?.content || ""))
    : [];
  const texts = [String(message || ""), ...said];
  return all.filter((family) => onPage.includes(family) || texts.some((text) => BOARD_WORK_FAMILIES[family].test(text)));
};

/** 보드 갈래(활동·보드·결재) 일인가. 일정 갈래는 보드 일이 아니다. */
export const isBoardWork = (args = {}) => boardWorkFamilies(args).some((family) => family !== "schedule");

/** createAgentTools에 넘길 표시: boardWork(갈래가 하나라도 맞는지, 일정 포함)와 work(맞은 갈래). */
export const boardWorkDeps = (args = {}) => {
  const work = boardWorkFamilies(args);
  return { boardWork: work.length > 0, work };
};
