/**
 * 기본 보드 문서 틀(#2825). 문서 템플릿 8종과, 보드 템플릿이 담는 문서가 같은 틀을 쓴다(두 벌로 두지 않는다).
 *
 * 본문은 보드 문서가 저장하는 마크다운 그대로다(글 에디터의 `serializeEditorMarkdown`이 내는 모양):
 * 블록 사이는 빈 줄 하나, 목록은 `- `, 꾸밈 없는 표는 파이프 표(빈 칸은 공백 둘), 끝에 줄 바꿈이 없다.
 * 편집기에서 열어 저장해도 글자가 달라지지 않는 모양만 쓴다 — 그래서 빈 목록 줄(`- <p></p>`로 저장된다)은 쓰지 않고,
 * 채울 자리는 머리말(제목만 있는 구역), 이름표만 있는 목록 줄(`- 일시:`), 빈 줄이 있는 표로 둔다. 문서는 표로 끝내지 않는다
 * (편집기가 표 뒤에 빈 문단을 붙여 저장한다).
 * 실제 학교·사람 이름, 날짜, 연락처는 넣지 않는다.
 */

const section = (title) => `## ${title}`;
/** 이름표만 있는 목록: `- 일시:` */
const labels = (...names) => names.map((name) => `- ${name}:`).join("\n");
const row = (cells) => `| ${cells.join(" | ")} |`;
/**
 * 파이프 표. rows가 수면 그만큼의 빈 줄, 배열이면 줄마다 앞 칸부터 채우고 나머지는 비운다.
 * @param {string[]} heads
 * @param {number|string[][]} rows
 */
const table = (heads, rows) => {
  const lines = typeof rows === "number" ? Array.from({ length: rows }, () => []) : rows;
  return [row(heads), row(heads.map(() => "---")), ...lines.map((cells) => row(heads.map((_, index) => cells[index] || "")))].join("\n");
};
const body = (...blocks) => blocks.join("\n\n");

const todoTable = () => table(["할 일", "맡은 사람", "기한"], 3);

/**
 * 문서 틀. key는 이 폴더 안에서만 쓰는 이름이다.
 * category: 문서의 분류(Post.category), description: 문서 템플릿의 설명.
 * @type {Readonly<Record<string, { title: string, category: string, description: string, content: string }>>}
 */
export const BOARD_DOCS = Object.freeze({
  meetingNotes: {
    title: "주간 회의록",
    category: "회의",
    description: "안건, 논의와 결정, 다음 할 일을 적는 회의록 틀",
    content: body(
      section("회의 정보"),
      labels("일시", "장소", "참석", "기록"),
      section("안건과 결정"),
      table(["안건", "논의", "결정"], 3),
      section("다음 할 일"),
      todoTable(),
      section("다음 회의"),
      labels("일시", "안건")
    ),
  },
  weeklyNotice: {
    title: "주간 안내",
    category: "안내",
    description: "한 주의 일정과 준비물, 가정에 알릴 것을 적는 가정통신 틀",
    content: body(
      section("이번 주 일정"),
      table(["요일", "일정", "준비물"], [["월"], ["화"], ["수"], ["목"], ["금"]]),
      section("알립니다"),
      section("제출할 것"),
      table(["내용", "기한"], 2),
      section("가정에 부탁드립니다")
    ),
  },
  lessonGuide: {
    title: "수업 안내문",
    category: "안내",
    description: "수업 목표, 주차별 계획, 평가 방법을 알리는 안내문 틀",
    content: body(
      section("수업 개요"),
      labels("과목", "대상", "시간", "장소"),
      section("수업 목표"),
      section("주차별 계획"),
      table(["주차", "주제", "활동", "과제"], 4),
      section("평가"),
      table(["평가 항목", "비율", "방법"], 3),
      section("준비물과 약속")
    ),
  },
  projectPlan: {
    title: "프로젝트 계획서",
    category: "계획",
    description: "탐구 질문, 역할, 일정, 산출물을 정하는 계획서 틀",
    content: body(
      section("개요"),
      labels("프로젝트 이름", "기간", "모둠"),
      section("탐구 질문"),
      section("목표"),
      section("역할"),
      table(["이름", "맡은 일"], 4),
      section("일정"),
      table(["주차", "할 일", "산출물"], 4),
      section("필요한 것"),
      section("발표와 공유")
    ),
  },
  fieldTripNotice: {
    title: "현장체험학습 안내",
    category: "안내",
    description: "일정, 준비물, 안전 수칙, 비용을 알리는 안내문 틀",
    content: body(
      section("개요"),
      labels("일시", "장소", "대상", "인솔"),
      section("일정"),
      table(["시간", "활동", "장소"], 4),
      section("준비물"),
      section("안전 수칙"),
      section("비용"),
      labels("금액", "내는 방법", "기한"),
      section("참가 신청"),
      labels("신청 방법", "기한")
    ),
  },
  parentMeetingRecord: {
    title: "학부모 상담 기록",
    category: "기록",
    description: "상담 주제, 나눈 이야기, 후속 조치를 적는 기록 틀",
    content: body(
      section("상담 정보"),
      labels("일시", "방법", "학생", "보호자", "상담자"),
      section("상담 주제"),
      section("나눈 이야기"),
      section("함께 정한 것"),
      section("후속 조치"),
      todoTable(),
      section("다음 상담"),
      labels("일시", "방법")
    ),
  },
  classRules: {
    title: "학급 규칙",
    category: "규칙",
    description: "학급이 함께 정한 약속과 지키는 방법을 적는 틀",
    content: body(
      section("우리가 바라는 학급"),
      section("약속"),
      table(["약속", "지키는 방법"], 5),
      section("지키지 못했을 때"),
      section("규칙을 고칠 때"),
      labels("제안하는 방법", "정하는 때")
    ),
  },
  eventPlan: {
    title: "행사 계획서",
    category: "계획",
    description: "목적, 프로그램, 준비, 예산을 정하는 행사 계획서 틀",
    content: body(
      section("개요"),
      labels("행사 이름", "일시", "장소", "대상", "담당"),
      section("목적"),
      section("프로그램"),
      table(["시간", "내용", "담당"], 4),
      section("준비"),
      todoTable(),
      section("예산"),
      table(["항목", "금액", "비고"], 3),
      section("안전 계획"),
      section("마친 뒤 돌아보기")
    ),
  },
  projectGuide: {
    title: "프로젝트 안내",
    category: "안내",
    description: "프로젝트의 탐구 질문, 일정, 제출 방법을 알리는 안내 틀",
    content: body(
      section("프로젝트 소개"),
      section("탐구 질문"),
      section("일정"),
      table(["주차", "활동", "제출할 것"], 4),
      section("제출하는 곳"),
      table(["활동", "언제"], [["프로젝트 활동 일지"], ["주차별 활동 보고"], ["주차별 자기평가"], ["토론 활동지"]]),
      section("모둠"),
      table(["모둠", "구성원"], 3),
      section("알아 둘 것")
    ),
  },
  assessmentCriteria: {
    title: "평가 기준",
    category: "안내",
    description: "평가 항목과 수준별 기준을 알리는 틀",
    content: body(
      section("평가 항목"),
      table(["항목", "비율", "보는 것"], 4),
      section("수준별 기준"),
      table(["수준", "기준"], [["잘함"], ["보통"], ["노력 필요"]]),
      section("제출과 기한")
    ),
  },
  staffGuide: {
    title: "업무 안내",
    category: "안내",
    description: "보드에서 올리는 업무와 결재선, 담당을 알리는 틀",
    content: body(
      section("이 보드에서 하는 일"),
      table(["업무", "올리는 곳", "결재선", "담당"], [
        ["기안", "기안"],
        ["휴가", "휴가 신청"],
        ["출장", "출장 신청"],
        ["강의실", "강의실 신청"],
        ["기자재", "기자재 신청"],
      ]),
      section("처리 기한"),
      section("알아 둘 것")
    ),
  },
  clubIntro: {
    title: "동아리 소개",
    category: "안내",
    description: "동아리가 하는 일과 모이는 때, 학기 계획을 알리는 틀",
    content: body(
      section("소개"),
      section("모임"),
      labels("모이는 때", "모이는 곳", "지도교사"),
      section("이번 학기 계획"),
      table(["주차", "활동"], 4),
      section("가입 방법")
    ),
  },
  clubRules: {
    title: "활동 규칙",
    category: "규칙",
    description: "동아리 모임의 약속과 출석, 물품 사용을 정하는 틀",
    content: body(
      section("모임 약속"),
      table(["약속", "지키는 방법"], 4),
      section("출석"),
      section("물품과 공간"),
      section("규칙을 고칠 때")
    ),
  },
  readingList: {
    title: "읽을거리 목록",
    category: "안내",
    description: "함께 읽을 책과 읽는 기간, 나눌 질문을 적는 틀",
    content: body(
      section("읽을거리"),
      table(["책", "지은이", "읽는 기간", "비고"], 5),
      section("읽는 방법"),
      labels("읽기 점검표", "필기·정리 노트"),
      section("함께 나눌 질문")
    ),
  },
});

/**
 * 문서 틀을 보드 문서의 옮길 모양으로(templateConverter/boardPost.js의 「템플릿」 쓰임이 내는 모양과 같다).
 * @param {string} key BOARD_DOCS의 열쇠
 * @param {{ pinned?: boolean }} [options]
 * @returns {{ title: string, content: string, isPinned: boolean, category: string }}
 */
export const boardDocPayload = (key, { pinned = false } = {}) => {
  const doc = BOARD_DOCS[key];
  if (!doc) throw new Error(`모르는 문서 틀: ${key}`);
  return { title: doc.title, content: doc.content, isPinned: pinned, category: doc.category };
};

/** 문서 템플릿 8종. 파일 이름 → 문서 틀과 템플릿 이름(문서 제목과 다를 때만 적는다). */
export const DOC_TEMPLATES = Object.freeze({
  "doc-meeting-notes.json": { doc: "meetingNotes" },
  "doc-weekly-notice.json": { doc: "weeklyNotice", title: "주간 안내 (가정통신)" },
  "doc-lesson-guide.json": { doc: "lessonGuide" },
  "doc-project-plan.json": { doc: "projectPlan" },
  "doc-field-trip-notice.json": { doc: "fieldTripNotice" },
  "doc-parent-meeting-record.json": { doc: "parentMeetingRecord" },
  "doc-class-rules.json": { doc: "classRules" },
  "doc-event-plan.json": { doc: "eventPlan" },
});
