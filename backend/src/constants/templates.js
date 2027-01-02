/**
 * 공용 템플릿의 종류·공유 범위·형식 버전(#2778). 모델과 변환기가 같은 목록을 쓴다.
 */
export const BOARD_ACTIVITY = "boardActivity";
/** 관리자 양식 종류. Form.type과 같은 글자다. */
export const ADMIN_FORM_TYPES = Object.freeze(["timetable", "syllabus", "print"]);
/** 꾸러미(#2791): 기록 양식·평가 항목·관리자 양식을 한 묶음으로 담는다. */
export const PACK = "pack";
/** 보드 문서와 보드(#2822). 보드는 꾸러미처럼 활동·문서 여러 개를 담는다. */
export const BOARD_POST = "boardPost";
export const BOARD = "board";
/** 보드에서 만들고 쓰는 종류. 권한은 종류가 아니라 원본·대상 보드마다 본다(학교 관리자가 아니어도 쓴다). */
export const BOARD_KINDS = Object.freeze([BOARD_ACTIVITY, BOARD_POST, BOARD]);
export const TEMPLATE_KINDS = Object.freeze([BOARD_ACTIVITY, ...ADMIN_FORM_TYPES, PACK, BOARD_POST, BOARD]);

/** 변환기만 아는 종류(#2791). 따로 템플릿으로 저장하지 않고 꾸러미 안에 담긴다. 모델의 칸 이름과 같은 글자다. */
export const RECORD_FORM = "formArchive";
export const EVALUATION_ITEM = "formEvaluation";

/** 꾸러미를 적용할 때 고르는 갈래. 들어가는 순서와 같다(기록 양식 → 평가 항목 → 시간표·강의계획서 → 출력 양식). */
export const PACK_PARTS = Object.freeze([RECORD_FORM, EVALUATION_ITEM, "timetable", "syllabus", "print"]);

/** 「전체」(#2798): 모든 학원에 보인다. 저장할 수 있는 사람은 누구나 고를 수 있다(#2818: 공개 요청·소유자 승인 없이 바로 보인다). */
export const GLOBAL_SCOPE = "global";
/** 「전체」로 나눌 수 있는 종류(#2801: 꾸러미에서 보드 활동·관리자 양식까지, #2822: 보드 문서·보드). 이 목록 밖의 종류는 범위가 「전체」로 저장되어 있어도 학원 밖에 보이지 않는다. */
export const GLOBAL_KINDS = Object.freeze([...TEMPLATE_KINDS]);
/** 「아카데미」: 만든 학원의 사람 모두. 저장되는 글자는 처음부터 school이다(화면 이름만 #2818에서 「우리 학교」→「아카데미」). */
export const ACADEMY_SCOPE = "school";
/** 공유 범위 전부. 저장·수정·파일 올리기가 모두 이 가운데서 고른다. private: 만든 사람만. */
export const TEMPLATE_SCOPES = Object.freeze(["private", ACADEMY_SCOPE, GLOBAL_SCOPE]);

/**
 * 분류(#2813): 템플릿 고르기 창이 묶어 보여 주는 묶음. 보드 활동 템플릿만 분류를 갖는다(관리자 양식과 꾸러미는 종류가 곧 묶음이다).
 * request: 신청·결재 · lesson: 수업 활동 · record: 기록·성찰 · survey: 조사·예약 · etc: 기타. 분류가 없는 템플릿은 기타로 본다.
 */
export const TEMPLATE_CATEGORIES = Object.freeze(["request", "worksheet", "lesson", "record", "survey", "etc"]);
/** 분류를 갖는 종류의 템플릿에 적힌 분류. 목록 밖의 값이거나 분류가 없는 종류면 undefined(= 저장하지 않는다). */
export const templateCategoryOf = (kind, category) => (kind === BOARD_ACTIVITY && TEMPLATE_CATEGORIES.includes(category) ? category : undefined);

/** 템플릿 본문(payload)의 형식 버전. 본문 모양이 바뀌면 올리고, 적용할 때 모르는 버전은 거절한다. */
export const TEMPLATE_FORMAT_VERSION = 1;
