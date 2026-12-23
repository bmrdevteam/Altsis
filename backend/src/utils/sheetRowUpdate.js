import { getCirculationConfig } from "./approvalLine.js";
import { sentence } from "../messages/sentences.js";

const APPROVER_NON_EDITABLE_FIELD_TYPES = new Set([
  "multiDate",
  "multiSelect",
  "userSelect",
  "link",
  "checkbox",
  "rating",
  "scale",
  "counter",
  "approval",
  "circulation",
  "content",
  "aiChat",
  // 응답자 본인만 쓰는 값 (결재자가 남의 서명·그림·위치를 바꾸지 못하게)
  "signature",
  "drawing",
  "location",
]);

/**
 * Classify one PUT /alt-sheet-rows/:id field update.
 * Approval state is always a server-side transition.
 * Cancel is allowed only for the latest approver (`canCancelThisField`).
 * A line edit (`value.lineEdit`) is allowed only for the current approver.
 * Pick circulation may be rewritten by an admin or current approver.
 */
export function authorizeSheetRowFieldUpdate({
  field,
  value,
  isAdmin,
  canApproveAny,
  isCurrentFieldApprover,
  canCancelThisField,
}) {
  if (!field) {
    return { ok: false, ...sentence("rowItemNotFound") };
  }

  if (field.type === "approval") {
    if (value?.lineEdit) {
      if (!isCurrentFieldApprover) {
        return { ok: false, ...sentence("notCurrentApprover") };
      }
      return { ok: true, kind: "approvalLineEdit" };
    }
    if (value?.status === "cancelled") {
      if (!canCancelThisField) {
        return { ok: false, ...sentence("noApprovalCancelPermission") };
      }
      return { ok: true, kind: "approvalCancel" };
    }
    if (value?.status !== "approved" && value?.status !== "rejected") {
      return { ok: false, ...sentence("invalidApprovalStatus") };
    }
    if (!isCurrentFieldApprover) {
      return { ok: false, ...sentence("notCurrentApprover") };
    }
    return { ok: true, kind: "approval" };
  }

  if (field.type === "circulation") {
    if (!isAdmin && !canApproveAny) {
      return { ok: false, ...sentence("noEditPermission") };
    }
    if (getCirculationConfig(field).mode !== "pick") {
      return { ok: false, ...sentence("submittedCirculationNoChange") };
    }
    return { ok: true, kind: "circulation" };
  }

  if (isAdmin) {
    return { ok: true, kind: "field" };
  }

  if (
    !canApproveAny ||
    field.permission !== "respondent" ||
    APPROVER_NON_EDITABLE_FIELD_TYPES.has(field.type)
  ) {
    return { ok: false, ...sentence("noEditPermission") };
  }

  return { ok: true, kind: "field" };
}
