/**
 * 활동 양식 응답 초안(저장) 규칙.
 * 제출 파이프라인(필수·중복·결재·퀴즈)과 분리한다.
 */
import { getRequiredResponseCount, isFieldVisible } from "./altForms.js";
import {
  isWeekdayScheduleEnabled,
  resolveOccurrenceKey,
} from "./weekdaySchedule.js";
import { sentence } from "../messages/sentences.js";
import { isApprovalRejected } from "../utils/approvalLine.js";

/**
 * 저장 시 respondent 필드만 추출. 필수값 검사는 하지 않는다.
 * @param {Object} form
 * @param {Record<string, any>} bodyData
 * @param {{ now?: Date, timeZone?: string }} [clock] 자동 값 조건의 기준(altForms.conditionClock)
 */
export const collectRespondentFieldData = (form, bodyData = {}, clock) => {
  const respondentFields = (form.fields || []).filter(
    (f) => f.permission === "respondent" && f.type !== "content"
  );
  const data = {};
  for (const field of respondentFields) {
    const fieldId = field._id.toString();
    if (!isFieldVisible(field, bodyData, clock)) {
      data[fieldId] = null;
      continue;
    }
    if (fieldId in bodyData) {
      data[fieldId] = bodyData[fieldId];
    }
  }
  return { respondentFields, data };
};

/**
 * 낼 수 있는 횟수를 쓴 응답. 한 번만 내는 활동에서 반려된 응답은 세지 않아, 고쳐서 새로 낼 수 있다.
 * 반려된 응답은 기록으로 남는다(지우거나 덮어쓰지 않는다). 화면의 altBoard/activityStatusVisual.ts와 같은 규칙.
 */
export const spentRows = (form, submittedRows = []) =>
  form?.settings?.allowMultipleResponses
    ? submittedRows
    : submittedRows.filter((row) => !isApprovalRejected(row, form?.fields));

/**
 * 새 초안을 만들 수 있는지. 기존 초안 갱신(updatingDraftId)은 횟수 제한 없음.
 * @returns {{ allowed: boolean, message?: string, existingDraft?: object }}
 */
export const checkDraftSaveLimit = (
  form,
  submittedRows = [],
  draftRows = [],
  { updatingDraftId, now = new Date(), occurrenceKey = null, zone } = {}
) => {
  if (updatingDraftId) {
    return { allowed: true };
  }

  if (form?.settings?.directInputMode) {
    return { allowed: false, ...sentence("directInputNoSave") };
  }

  if (!form?.settings?.allowMultipleResponses) {
    if (spentRows(form, submittedRows).length > 0) {
      return { allowed: false, ...sentence("alreadyResponded") };
    }
    if (draftRows.length > 0) {
      return { allowed: true, existingDraft: draftRows[0] };
    }
    return { allowed: true };
  }

  const target = getRequiredResponseCount(form, zone);
  if (
    target != null &&
    submittedRows.length + draftRows.length >= target
  ) {
    return { allowed: false, ...sentence("responseTargetReached", { n: target }) };
  }
  if (isWeekdayScheduleEnabled(form)) {
    const resolved = resolveOccurrenceKey(
      form,
      now,
      occurrenceKey,
      submittedRows,
      zone
    );
    if (resolved.error) {
      return { allowed: false, message: resolved.error, code: resolved.code };
    }
    if (resolved.occurrence) {
      const existingForOcc = draftRows.find(
        (row) =>
          typeof row?._weekdayOccurrenceKey === "string" &&
          row._weekdayOccurrenceKey.trim() === resolved.occurrence.key
      );
      if (existingForOcc) {
        return { allowed: true, existingDraft: existingForOcc };
      }
    }
  }
  return { allowed: true };
};

/** 본인 초안은 응답 수정 설정과 무관하게 삭제 가능 */
export const canOwnerDeleteDraft = (row, userId) => {
  if (!row || !userId) return false;
  if (!row.isDraft) return false;
  const respondentId = row._respondent?._id || row._respondent;
  return !!respondentId && String(respondentId) === String(userId);
};

/** 초안 제출 승격 시 allowResubmit이 필요 없다 */
export const needsAllowResubmitToEdit = (row) => {
  if (!row) return true;
  return !row.isDraft;
};
