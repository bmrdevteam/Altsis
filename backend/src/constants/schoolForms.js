/**
 * 기록 양식(School.formArchive)과 평가 항목(Season.formEvaluation)의 허용값(#2791).
 * 모델의 enum과 템플릿 변환기의 검사가 이 목록 하나를 쓴다.
 */
export const RECORD_DATA_TYPES = Object.freeze(["array", "object"]);
export const RECORD_FIELD_TYPES = Object.freeze(["select", "input", "input-number", "file", "file-image"]);

export const EVALUATION_TYPES = Object.freeze(["input", "input-number", "select", "file"]);
export const EVALUATION_COMBINE_BY = Object.freeze(["term", "year"]);
export const EVALUATION_AUTH_OPTIONS = Object.freeze(["editByStudent", "editByTeacher", "editByTeacherAndStudentCanView"]);
