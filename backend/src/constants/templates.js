/**
 * 공용 템플릿의 종류·공유 범위·형식 버전(#2778). 모델과 변환기가 같은 목록을 쓴다.
 */
export const BOARD_ACTIVITY = "boardActivity";
/** 관리자 양식 종류. Form.type과 같은 글자다. */
export const ADMIN_FORM_TYPES = Object.freeze(["timetable", "syllabus", "print"]);
export const TEMPLATE_KINDS = Object.freeze([BOARD_ACTIVITY, ...ADMIN_FORM_TYPES]);

/** private: 만든 사람만. school: 만든 학원의 사람 모두(화면의 「우리 학교」). */
export const TEMPLATE_SCOPES = Object.freeze(["private", "school"]);

/** 템플릿 본문(payload)의 형식 버전. 본문 모양이 바뀌면 올리고, 적용할 때 모르는 버전은 거절한다. */
export const TEMPLATE_FORMAT_VERSION = 1;
