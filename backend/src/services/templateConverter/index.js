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
 * | formArchive    | School.formArchive[] | template (#2791)         |
 * | formEvaluation | Season.formEvaluation[] | template (#2791)      |
 * | pack           | 위 셋을 고른 묶음    | template (#2791)         |
 * | boardPost      | Post                 | clone · template (#2822) |
 * | board          | Board와 고른 활동·문서 | clone · template (#2822) |
 *
 * 템플릿을 파일로 내보내고 올린 파일을 템플릿 본문으로 받는 일은 templateFile.js가 한다(#2804). 받을 때 위 종류마다의 받기를 그대로 거친다.
 */
import { exportBoardActivity, importBoardActivity, converterError } from "./boardActivity.js";
import { exportAdminForm, importAdminForm } from "./adminForm.js";
import { exportEvaluationItem, exportRecordForm, importEvaluationItem, importRecordForm } from "./schoolForms.js";
import { exportPack, importPack } from "./pack.js";
import { exportBoardPost, importBoardPost } from "./boardPost.js";
import { exportBoard, importBoard } from "./board.js";
import { ADMIN_FORM_TYPES, BOARD, BOARD_ACTIVITY, BOARD_POST, EVALUATION_ITEM, PACK, RECORD_FORM } from "../../constants/templates.js";

export const isAdminFormKind = (kind) => ADMIN_FORM_TYPES.includes(kind);

/**
 * @param {string} kind TEMPLATE_KINDS, 또는 꾸러미에 담기는 formArchive · formEvaluation
 * @param {object} source 저장된 양식(AltForm, Form, 기록 양식 항목, 평가 항목, Post), 꾸러미에 담을 것들, 또는 보드와 담을 활동·문서({ board, activities, posts })
 * @param {"clone"|"file"|"template"} purpose
 * @returns {object} 옮길 모양
 */
export const exportForTransfer = (kind, source, purpose) => {
  if (kind === BOARD_ACTIVITY) return exportBoardActivity(source, purpose);
  if (isAdminFormKind(kind)) {
    if (source?.type !== kind) throw converterError("UNSUPPORTED_KIND");
    return exportAdminForm(source, purpose);
  }
  if (kind === RECORD_FORM) return exportRecordForm(source, purpose);
  if (kind === EVALUATION_ITEM) return exportEvaluationItem(source, purpose);
  if (kind === PACK) return exportPack(source, purpose);
  if (kind === BOARD_POST) return exportBoardPost(source, purpose);
  if (kind === BOARD) return exportBoard(source, purpose);
  throw converterError("UNSUPPORTED_KIND");
};

/**
 * @param {string} kind TEMPLATE_KINDS, 또는 formArchive · formEvaluation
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
  if (kind === RECORD_FORM) return importRecordForm(portable);
  if (kind === EVALUATION_ITEM) return importEvaluationItem(portable);
  if (kind === PACK) return importPack(portable, options);
  if (kind === BOARD_POST) return importBoardPost(portable, options);
  if (kind === BOARD) return importBoard(portable, options);
  throw converterError("UNSUPPORTED_KIND");
};

export { converterError };
