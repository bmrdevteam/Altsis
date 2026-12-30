/**
 * 설정 카드에서 고르는 「형태」. 초안 스킬마다 한 줄씩이고, 화면의 목록도 여기서 만든다(npm run sync-sayings → alterUi/serverWords.json).
 * 고르면 그 형태의 견본이나 짜임이 지시문에 함께 간다. 고르지 않으면 요청 글에서 정한다. No domain imports.
 *
 * id는 요청에 실리고 name은 설정 기록에 저장된다. 이미 저장된 기록이 있으니 이름을 바꾸면 옛 이름도 받는다(services/alterSetup.js).
 * 이름의 영어는 core/panelWords.js의 setupWord에 있다.
 */
const shapes = (rows) => Object.freeze(rows.map((row) => Object.freeze(row)));

/** 활동 형태의 묶음. 화면에서 줄을 나눈다. */
export const ACTIVITY_GROUPS = Object.freeze({ learn: "배우기", check: "살피기", collect: "받기" });

export const DRAFT_SHAPES = Object.freeze({
  document: shapes([
    { id: "parent-letter", name: "가정통신문" },
    { id: "notice", name: "공지" },
    { id: "minutes", name: "회의록" },
    { id: "plan", name: "계획서" },
    { id: "report", name: "보고서" },
    { id: "lesson-plan", name: "수업안" },
    { id: "worksheet", name: "활동지" },
    { id: "manual", name: "매뉴얼" },
  ]),
  activity: shapes([
    { id: "general", name: "수업 활동", group: "learn" },
    { id: "aiTalk", name: "AI와 대화", group: "learn" },
    { id: "fieldwork", name: "현장 조사", group: "learn" },
    { id: "sharing", name: "함께 보기", group: "learn" },
    { id: "quiz", name: "퀴즈", group: "check" },
    { id: "assessment", name: "평가 활동", group: "check" },
    { id: "peerReview", name: "동료 평가", group: "check" },
    { id: "log", name: "꾸준히 기록", group: "check" },
    { id: "survey", name: "설문·조사", group: "collect" },
    { id: "application", name: "신청·접수", group: "collect" },
    { id: "consent", name: "동의·회신", group: "collect" },
  ]),
  deck: shapes([
    { id: "lesson", name: "수업" },
    { id: "project", name: "프로젝트 발표" },
    { id: "parents", name: "학부모 총회" },
    { id: "school", name: "학교 소개" },
    { id: "meeting", name: "회의와 연수" },
    { id: "event", name: "행사 진행" },
  ]),
  sheet: shapes([
    { id: "grades", name: "성적 정리표" },
    { id: "attendance", name: "출석부" },
    { id: "budget", name: "예산과 지출" },
    { id: "timetable", name: "시간표" },
    { id: "calendar", name: "학사 일정" },
    { id: "counsel", name: "상담 기록" },
    { id: "roster", name: "명단" },
  ]),
  site: shapes([
    { id: "school", name: "학교 소개" },
    { id: "admission", name: "신입생 모집" },
    { id: "festival", name: "축제 안내" },
    { id: "class", name: "학급 누리집" },
    { id: "portfolio", name: "포트폴리오" },
    { id: "club", name: "동아리 모집" },
    { id: "project", name: "수업과 프로젝트" },
  ]),
  form: shapes([
    // type: 이 형태로 만들 수 있는 양식 종류. 열린 양식의 종류가 다르면 고를 수 없다
    { id: "timetable", name: "시간표", type: "timetable" },
    { id: "syllabus", name: "강의계획서", type: "syllabus" },
    { id: "grades", name: "성적표", type: "print" },
    { id: "record", name: "생활기록부", type: "print" },
    { id: "award", name: "상장과 수료증", type: "print" },
    { id: "certificate", name: "증명서", type: "print" },
  ]),
});

/** 활동에 「꼭 넣을 것」. 지시문에 실리는 말은 services/activityShape.js에 있다. */
export const ACTIVITY_MUST = shapes([
  { id: "file", name: "파일" },
  { id: "link", name: "링크" },
  { id: "drawing", name: "손그림" },
  { id: "location", name: "위치" },
  { id: "signature", name: "서명" },
  { id: "aiChat", name: "AI 챗봇" },
  { id: "userSelect", name: "사용자 선택" },
  { id: "weekday", name: "요일마다" },
  { id: "share", name: "결과 공유" },
  { id: "seats", name: "선착순·예약" },
  { id: "showWhen", name: "조건부 표시" },
]);

/** 고른 형태. 모르는 값이면 null */
export const draftShape = (kind, id) => DRAFT_SHAPES[kind]?.find((one) => one.id === id) ?? null;

export const shapeNames = (...kinds) => [...new Set(kinds.flatMap((kind) => DRAFT_SHAPES[kind].map(({ name }) => name)))];
