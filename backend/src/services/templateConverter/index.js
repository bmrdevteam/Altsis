/**
 * 템플릿 변환기의 입구(#2778). 양식을 「옮길 모양」으로 내보내고, 옮길 모양을 새 양식에 넣을 값으로 받는다.
 * 보드 활동의 복제·내려받기·올리기와 관리자 양식의 복제, 공용 템플릿 저장·적용이 모두 이 두 함수를 거친다.
 *
 * | 종류(kind)     | 원본                 | 쓰임(purpose)            |
 * | :------------- | :------------------- | :----------------------- |
 * | boardActivity  | AltForm              | clone · file · template  |
 * | timetable      | Form(type timetable) | clone · template         |
 * | syllabus       | Form(type syllabus)  | clone · template         |
 * | print          | Form(type print)     | clone · template         |
 */
import { exportBoardActivity, importBoardActivity, converterError } from "./boardActivity.js";
import { exportAdminForm, importAdminForm } from "./adminForm.js";
import { ADMIN_FORM_TYPES, BOARD_ACTIVITY } from "../../constants/templates.js";

export const isAdminFormKind = (kind) => ADMIN_FORM_TYPES.includes(kind);

/**
 * @param {string} kind TEMPLATE_KINDS
 * @param {object} source 저장된 양식(AltForm 또는 Form)
 * @param {"clone"|"file"|"template"} purpose
 * @returns {object} 옮길 모양
 */
export const exportForTransfer = (kind, source, purpose) => {
  if (kind === BOARD_ACTIVITY) return exportBoardActivity(source, purpose);
  if (isAdminFormKind(kind)) {
    if (source?.type !== kind) throw converterError("UNSUPPORTED_KIND");
    return exportAdminForm(source, purpose);
  }
  throw converterError("UNSUPPORTED_KIND");
};

/**
 * @param {string} kind TEMPLATE_KINDS
 * @param {object} portable 옮길 모양
 * @param {{ academyId?: string, trusted?: boolean, schoolId?: string }} [options]
 * @returns {object} 새 양식에 넣을 값
 */
export const importFromTransfer = (kind, portable, options = {}) => {
  if (kind === BOARD_ACTIVITY) return importBoardActivity(portable, options);
  if (isAdminFormKind(kind)) {
    if (portable?.type !== kind) throw converterError("UNSUPPORTED_KIND");
    return importAdminForm(portable, options);
  }
  throw converterError("UNSUPPORTED_KIND");
};

export { converterError };
