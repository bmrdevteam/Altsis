/**
 * 활동(AltForm) 삭제의 단 하나의 길.
 *
 * 활동 화면(DELETE /alt-forms/:id)과 웹앱 API(DELETE /alt-apps/:formId)가 이 함수만 부른다.
 * 전에는 웹앱 API가 따로 앱·기록·파일을 지웠고, 보기 권한(loadAppContext)만 확인해서
 * 응답자도 앱과 올린 파일을 지울 수 있었다. 삭제 권한(canModifyForm)과
 * "공개 중이면 비공개로 돌린 뒤 삭제" 규칙을 여기서만 정해, 길마다 규칙이 갈라지지 않게 한다.
 */
import { logger } from "../log/logger.js";
import { AltForm, AltFormFavorite, AltSheet, AltSheetRow, Board, QuizAttempt } from "../models/index.js";
import { PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { canModifyForm } from "./altForms.js";
import { syncFormCalendar } from "./altFormCalendar.js";
import { purgeAppByForm } from "./altApps.js";

export const FORM_PUBLIC_DELETE_BLOCKED =
  "공개 중인 양식은 비공개로 전환한 뒤 삭제할 수 있습니다.";

function fail(status, message, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

/**
 * 활동을 지운다(soft delete). 웹앱이면 앱·기록·파일·공개 링크도 함께 닫는다.
 * @param {string} academyId
 * @param {string} formId
 * @param {Object} user 요청한 사용자
 * @param {{ kind?: string }} [options] kind를 주면 그 종류의 활동만 지운다.
 * @returns {Promise<Object>} 지운 활동
 */
export async function removeAltForm(academyId, formId, user, { kind } = {}) {
  const form = await AltForm(academyId).findById(formId);
  if (!form || (kind && form.kind !== kind)) {
    throw fail(404, __NOT_FOUND("form"), "NOT_FOUND");
  }
  const board = await Board(academyId).findById(form.board);
  if (!board) throw fail(404, __NOT_FOUND("board"), "NOT_FOUND");

  if (!canModifyForm(form, board, user)) {
    throw fail(403, PERMISSION_DENIED, "FORBIDDEN");
  }
  if (!form.isDraft) {
    throw fail(400, FORM_PUBLIC_DELETE_BLOCKED, "FORM_PUBLIC");
  }

  form.isActive = false;
  await form.save();

  if (form.kind === "app") {
    await purgeAppByForm(academyId, form._id);
  }

  await AltSheet(academyId).updateOne({ form: form._id }, { isActive: false });
  await AltSheetRow(academyId).updateMany({ form: form._id }, { isActive: false });

  // 캘린더 잔여 일정 정리
  syncFormCalendar(academyId, form, board, user).catch((err) =>
    logger.error(`Form calendar sync failed: ${err.message}`)
  );

  await AltFormFavorite(academyId).deleteMany({ form: form._id });
  await QuizAttempt(academyId).deleteMany({ form: form._id });
  return form;
}
