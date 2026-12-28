/**
 * 양식(AltForm) 응답 행을 읽는 경로의 공통 권한 판정.
 *
 * 응답 목록·결재 목록·응답 수·중복 검사 조합처럼 양식의 응답을 읽는 경로는 모두 이 함수 하나로
 * "이 사람이 이 양식의 응답을 읽을 수 있는가, 읽는다면 어느 행까지인가"를 정한다.
 * 경로마다 따로 판정하면 새 경로가 판정을 빠뜨리기 쉬워서(응답 수·조합 조회가 그랬다) 한 곳에 모았다.
 */
import mongoose from "mongoose";
import { loadLiveFormBoard } from "./liveFormBoard.js";
import {
  canViewAllRows,
  getAltBoardRole,
  getFormViewerRole,
  isFormMember,
} from "./altForms.js";
import { boardAccess } from "./boardAccess.js";
import { hasSubmittedForReveal } from "./quizReveal.js";
import { settleExpiredAttempts } from "./quizExam.js";
import { buildApprovalAccessOr } from "../utils/approvalLine.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";
import { FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";

const fail = (status, message) => ({ error: { status, message } });

/**
 * @param {object} user - 요청한 사용자(req.user)
 * @param {unknown} formId - 요청의 form 값. 문자열 ObjectId만 받는다(객체·배열은 거절).
 * @returns {Promise<{ error?: { status: number, message: string }, form?: object, board?: object,
 *   query?: object, viewAll?: boolean, viewerRole?: string, submitted?: boolean }>}
 *   submitted는 퀴즈 결과를 「제출 즉시」 볼 수 있는 사람인지(services/quizReveal.js).
 *   query는 이 사람이 읽을 수 있는 제출 행만 고르는 조건이다(전체 열람자면 그 양식의 제출 행 전부).
 */
export const resolveSheetRowListAccess = async (user, formId) => {
  if (formId === undefined) return fail(400, FIELD_REQUIRED("form"));
  if (typeof formId !== "string" || !mongoose.Types.ObjectId.isValid(formId)) {
    return fail(404, __NOT_FOUND("form"));
  }

  const loaded = await loadLiveFormBoard(user.academyId, formId, { lean: true });
  if (loaded.error) return loaded;
  const { form, board } = loaded;
  await settleExpiredAttempts(user.academyId, form); // 시간이 끝난 시험은 저장된 답으로 낸 뒤에 읽는다

  // 학기 확인과 그 학기 역할을 보드 판정 하나로(services/boardAccess.js)
  const viewer = await boardAccess(user.academyId, board, user);
  const role = getAltBoardRole(board, user, viewer);
  const viewAll = canViewAllRows(form, board, user, viewer);
  const member = isFormMember(form, board, user, viewer);
  const viewerRole = getFormViewerRole(form, board, user, viewer) || "respondent";

  // 승인 필드가 있는 경우, 승인자도 접근 허용
  const accessOr = buildApprovalAccessOr(form, user.userId);

  if (!member && !role && accessOr.length === 0) return fail(403, PERMISSION_DENIED);

  const query = { form: form._id, ...submittedSheetRowFilter() };
  let submitted = true;

  if (viewAll) {
    // 기록 전체
  } else if (member || role === "respondent") {
    if (form.settings?.shareResponses) {
      // shareResponses 켜짐: 전체 행 열람 가능. 남의 채점 결과는 나도 낸 뒤에 보인다.
      submitted = await hasSubmittedForReveal(user.academyId, user._id, form);
    } else if (accessOr.length > 0) {
      query.$or = [{ _respondent: user._id }, ...accessOr];
    } else {
      query._respondent = user._id;
    }
  } else if (accessOr.length === 1) {
    // 역할 없지만 승인자·회람자로 지정된 행만
    Object.assign(query, accessOr[0]);
  } else if (accessOr.length > 1) {
    query.$or = accessOr;
  } else {
    return fail(403, PERMISSION_DENIED);
  }

  return { form, board, query, viewAll, viewerRole, submitted };
};

/**
 * 쿼리 문자열로 받은 중복 검사 필터({ 필드 id: 값 })에서 글자·숫자·참거짓 값만 남긴다.
 * 객체 값(연산자)이나 객체가 아닌 입력은 버려, 사용자가 DB 조건을 바꾸지 못하게 한다.
 * @param {unknown} raw
 * @returns {Record<string, string|number|boolean>}
 */
export const scalarFieldFilters = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const filters = {};
  for (const [fieldId, value] of Object.entries(raw)) {
    if (!mongoose.Types.ObjectId.isValid(fieldId)) continue;
    if (!["string", "number", "boolean"].includes(typeof value) || value === "") continue;
    filters[fieldId] = value;
  }
  return filters;
};
