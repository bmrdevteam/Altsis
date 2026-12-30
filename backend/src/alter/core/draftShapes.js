/**
 * 설정 카드에서 고르는 「형태」. 초안 스킬마다 한 줄씩이고, 화면의 목록도 여기서 만든다(npm run sync-sayings → alterUi/serverWords.json).
 * 고르면 그 형태의 견본이나 짜임이 지시문에 함께 간다. 고르지 않으면 요청 글에서 정한다. No domain imports.
 *
 * id는 요청에 실리고 name은 설정 기록에 저장된다. 이미 저장된 기록이 있으니 이름을 바꾸면 옛 이름도 받는다(services/alterSetup.js).
 * 이름의 영어는 core/panelWords.js의 setupWord에 있다.
 */
const shapes = (rows) => Object.freeze(rows.map(([id, name, group]) => Object.freeze({ id, name, ...(group && { group }) })));

/** 활동 형태의 묶음. 화면에서 줄을 나눈다. */
export const ACTIVITY_GROUPS = Object.freeze({ learn: "배우기", check: "살피기", collect: "받기" });

export const DRAFT_SHAPES = Object.freeze({
  document: shapes([
    ["parent-letter", "가정통신문"],
    ["notice", "공지"],
    ["minutes", "회의록"],
    ["plan", "계획서"],
    ["report", "보고서"],
    ["lesson-plan", "수업안"],
    ["worksheet", "활동지"],
    ["manual", "매뉴얼"],
  ]),
  activity: shapes([
    ["general", "수업 활동", "learn"],
    ["aiTalk", "AI와 대화", "learn"],
    ["fieldwork", "현장 조사", "learn"],
    ["sharing", "함께 보기", "learn"],
    ["quiz", "퀴즈", "check"],
    ["assessment", "평가 활동", "check"],
    ["peerReview", "동료 평가", "check"],
    ["log", "꾸준히 기록", "check"],
    ["survey", "설문·조사", "collect"],
    ["application", "신청·접수", "collect"],
    ["consent", "동의·회신", "collect"],
  ]),
  deck: shapes([
    ["lesson", "수업"],
    ["project", "프로젝트 발표"],
    ["parents", "학부모 총회"],
    ["school", "학교 소개"],
    ["meeting", "회의와 연수"],
    ["event", "행사 진행"],
  ]),
  sheet: shapes([
    ["grades", "성적 정리표"],
    ["attendance", "출석부"],
    ["budget", "예산과 지출"],
    ["timetable", "시간표"],
    ["calendar", "학사 일정"],
    ["counsel", "상담 기록"],
    ["roster", "명단"],
  ]),
  site: shapes([
    ["school", "학교 소개"],
    ["admission", "신입생 모집"],
    ["festival", "축제 안내"],
    ["class", "학급 누리집"],
    ["portfolio", "포트폴리오"],
    ["club", "동아리 모집"],
    ["project", "수업과 프로젝트"],
  ]),
  form: shapes([
    ["timetable", "시간표"],
    ["syllabus", "강의계획서"],
    ["grades", "성적표"],
    ["record", "생활기록부"],
    ["award", "상장과 수료증"],
    ["certificate", "증명서"],
  ]),
});

/** 고른 형태. 모르는 값이면 null */
export const draftShape = (kind, id) => DRAFT_SHAPES[kind]?.find((one) => one.id === id) ?? null;

export const shapeNames = (...kinds) => [...new Set(kinds.flatMap((kind) => DRAFT_SHAPES[kind].map(({ name }) => name)))];
