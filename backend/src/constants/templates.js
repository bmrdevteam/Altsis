/**
 * 공용 템플릿의 종류·공유 범위·형식 버전(#2778). 모델과 변환기가 같은 목록을 쓴다.
 */
export const BOARD_ACTIVITY = "boardActivity";
/** 관리자 양식 종류. Form.type과 같은 글자다. */
export const ADMIN_FORM_TYPES = Object.freeze(["timetable", "syllabus", "print"]);
/** 꾸러미(#2791): 기록 양식·평가 항목·관리자 양식을 한 묶음으로 담는다. */
export const PACK = "pack";
export const TEMPLATE_KINDS = Object.freeze([BOARD_ACTIVITY, ...ADMIN_FORM_TYPES, PACK]);

/** 변환기만 아는 종류(#2791). 따로 템플릿으로 저장하지 않고 꾸러미 안에 담긴다. 모델의 칸 이름과 같은 글자다. */
export const RECORD_FORM = "formArchive";
export const EVALUATION_ITEM = "formEvaluation";

/** 꾸러미를 적용할 때 고르는 갈래. 들어가는 순서와 같다(기록 양식 → 평가 항목 → 시간표·강의계획서 → 출력 양식). */
export const PACK_PARTS = Object.freeze([RECORD_FORM, EVALUATION_ITEM, "timetable", "syllabus", "print"]);

/** 「전체」(#2798): 모든 학원에 보인다. 소유자만 올리고 내린다(services/templates.js setTemplateScope). */
export const GLOBAL_SCOPE = "global";
/** 「전체」로 올릴 수 있는 종류(#2801: 꾸러미에서 보드 활동·관리자 양식까지). 이 목록 밖의 종류는 범위가 「전체」로 저장되어 있어도 학원 밖에 보이지 않는다. */
export const GLOBAL_KINDS = Object.freeze([BOARD_ACTIVITY, ...ADMIN_FORM_TYPES, PACK]);
/** 저장할 때 고르는 범위. private: 만든 사람만. school: 만든 학원의 사람 모두(화면의 「우리 학교」). */
export const TEMPLATE_SAVE_SCOPES = Object.freeze(["private", "school"]);
/** 「공개 요청」(#2801)을 할 수 있는 범위. 학원 안에 이미 나눈 것만 학원 밖으로 내 달라고 할 수 있다. */
export const PUBLISH_REQUEST_SCOPE = "school";
/** 모델이 받는 범위 전부. 「전체」는 저장할 때 고를 수 없고 소유자가 바꿔서만 된다(services/templates.js setTemplateScope). */
export const TEMPLATE_SCOPES = Object.freeze([...TEMPLATE_SAVE_SCOPES, GLOBAL_SCOPE]);

/**
 * 분류(#2813): 템플릿 고르기 창이 묶어 보여 주는 묶음. 보드 활동 템플릿만 분류를 갖는다(관리자 양식과 꾸러미는 종류가 곧 묶음이다).
 * request: 신청·결재 · lesson: 수업 활동 · record: 기록·성찰 · survey: 조사·예약 · etc: 기타. 분류가 없는 템플릿은 기타로 본다.
 */
export const TEMPLATE_CATEGORIES = Object.freeze(["request", "lesson", "record", "survey", "etc"]);
/** 분류를 갖는 종류의 템플릿에 적힌 분류. 목록 밖의 값이거나 분류가 없는 종류면 undefined(= 저장하지 않는다). */
export const templateCategoryOf = (kind, category) => (kind === BOARD_ACTIVITY && TEMPLATE_CATEGORIES.includes(category) ? category : undefined);

/** 템플릿 본문(payload)의 형식 버전. 본문 모양이 바뀌면 올리고, 적용할 때 모르는 버전은 거절한다. */
export const TEMPLATE_FORMAT_VERSION = 1;
