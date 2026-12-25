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

/** private: 만든 사람만. school: 만든 학원의 사람 모두(화면의 「우리 학교」). */
export const TEMPLATE_SCOPES = Object.freeze(["private", "school"]);

/** 템플릿 본문(payload)의 형식 버전. 본문 모양이 바뀌면 올리고, 적용할 때 모르는 버전은 거절한다. */
export const TEMPLATE_FORMAT_VERSION = 1;
