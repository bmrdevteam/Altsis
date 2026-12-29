/**
 * 화면이 Alter에 주는 고정 이름(`pageContext.label`)과 그 사전 키.
 *
 * 이 이름은 Alter(모델)에도 가는 값이라 화면이 주는 글자를 바꾸지 않는다(hooks/useRegisterAlter*.ts,
 * pages/courses/courseAlterText.ts, pages/boards/altBoard/boardAlterContext.ts 등). 여기서는 패널의
 * 「현재 화면」 배지를 **그리는 자리에서만** 알려진 이름을 화면 언어로 바꾼다(screenLabel.ts).
 *
 * - 이름 전체가 아래 표와 같으면 그 이름으로 바꾼다.
 * - 「보드 · 우리 반 · 문서」「강의계획서 · 제목」처럼 값이 끼는 이름은 「 · 」로 나눠, 화면이 붙인 머리말(첫 조각)과
 *   꼬리말(마지막 조각)만 바꾼다(#2728). 가운데 조각과, 표에 없는 조각은 사용자 글(보드·수업·활동 이름)이라 그대로 둔다.
 * - 학교·안내서가 지은 이름만 오는 화면(기록 양식 이름, 안내 문서 제목)은 글자가 같아도 바꾸지 않는다.
 * - 한국어 화면의 글은 받은 이름과 같은 글자다(screenLabel.test.ts가 이름마다 맞춰 본다).
 *
 * 여기의 한국어 이름은 비교에 쓰는 값이라 사전으로 옮기지 않는다(i18n 전환 목록에 넣지 않는 파일).
 */
export const SCREEN_NAME_KEYS = {
  캘린더: "calendar",
  "조회 대상 일정": "otherCalendar",
  "문서 작성": "writeDocument",
  "활동 작성": "writeActivity",
  "문서 점검": "reviewDocument",
  "양식 응답": "formResponse",
  "시간표 양식": "timetableForm",
  "강의계획서 양식": "syllabusForm",
  "출력 양식": "printForm",
  "양식 양식": "form",
  "양식 목록": "formList",
  강의계획서: "syllabus",
  "수강 신청": "enroll",
  "전체 수업 목록": "allCourses",
  "담당 수업": "mentoring",
  "개설 수업": "created",
  "수강 현황": "enrolled",
  "시간표·수강 수업": "timetable",
  "수업 개설": "addCourse",
  "수업 수정": "editCourse",
  "수업 · 사용자": "courseUsers",
  평가: "evaluation",
  보드: "board",
  "보드 문서": "boardDocs",
  "보드 글": "boardPost",
  "응답 기록": "sheet",
  활동: "activity",
} as const;

/** 이름을 학교·안내서가 짓는 화면: 기록(양식 이름), 안내(문서 제목) */
const USER_NAMED_PAGE_TYPES = new Set(["archive", "guide"]);

/** 고정 이름이면 사전 키(`alter:local.screenName.` 뒤), 아니면 null */
export const screenNameKey = (
  label: string,
  pageType?: string
): (typeof SCREEN_NAME_KEYS)[keyof typeof SCREEN_NAME_KEYS] | null =>
  (!pageType || !USER_NAMED_PAGE_TYPES.has(pageType)) && Object.prototype.hasOwnProperty.call(SCREEN_NAME_KEYS, label)
    ? SCREEN_NAME_KEYS[label as keyof typeof SCREEN_NAME_KEYS]
    : null;

/** 값이 낀 이름의 머리말(첫 조각) → `alter:local.screenName.` 키. 화면이 이름 앞에 붙이는 고정 낱말이다. */
const HEAD_KEYS = { 드라이브: "drive", 보드: "board", "보드 글": "boardPost", 강의계획서: "syllabus", "수업 개설": "addCourse", "수업 수정": "editCourse" } as const;
/** 값이 낀 이름의 꼬리말(마지막 조각) → `alter:local.screenTail.` 키. 화면이 이름 뒤에 붙이는 탭·종류 낱말이다. */
const TAIL_KEYS = { 문서: "docs", 활동: "activity", "응답 보기": "responses", 사용자: "users", 평가: "evaluation" } as const;
const SEP = " · ";
const own = <T extends object>(table: T, name: string): name is keyof T & string => Object.prototype.hasOwnProperty.call(table, name);

/** 꼬리말이 사람 수(「2명」 — 채점 화면이 「제목 · 2명」으로 준다)면 그 수, 아니면 null. */
const PEOPLE = "명";
const peopleCount = (text: string): number | null => (text.endsWith(PEOPLE) && /^\d+$/.test(text.slice(0, -PEOPLE.length)) ? Number(text.slice(0, -PEOPLE.length)) : null);

export type TScreenNamePiece = { text: string } | { name: (typeof HEAD_KEYS)[keyof typeof HEAD_KEYS] } | { tail: (typeof TAIL_KEYS)[keyof typeof TAIL_KEYS] } | { people: number };
/** 값이 낀 이름을 조각으로: 머리말·꼬리말은 사전 키, 나머지는 글 그대로. 조각이 하나뿐이거나 바꿀 조각이 없으면 null. */
export const screenNamePieces = (label: string, pageType?: string): TScreenNamePiece[] | null => {
  const parts = label.split(SEP);
  if (parts.length < 2 || (pageType && USER_NAMED_PAGE_TYPES.has(pageType))) return null;
  const last = parts.length - 1;
  const pieces: TScreenNamePiece[] = parts.map((text, i) => {
    const people = i === last ? peopleCount(text) : null;
    return i === 0 && own(HEAD_KEYS, text) ? { name: HEAD_KEYS[text] } : i === last && own(TAIL_KEYS, text) ? { tail: TAIL_KEYS[text] } : people !== null ? { people } : { text };
  });
  return pieces.some((piece) => !("text" in piece)) ? pieces : null;
};
export const SCREEN_NAME_SEP = SEP;
/** 드라이브에서 연 파일의 화면 이름. 대화에 저장되는 값이라 화면 언어와 무관하게 같은 글자다. */
export const driveFileScreen = (name: string) => `드라이브${SEP}${name}`;
