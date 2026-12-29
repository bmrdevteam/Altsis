import { FIELD_REQUIRED } from "../messages/index.js";
import { sentence } from "../messages/sentences.js";

export const BULK_APPROVE_MAX = 50;

/**
 * Validate POST /alt-sheet-rows/bulk-approve body.
 * @param {object} body
 * @returns {{ ok: true, form: string, items: { rowId: string, fieldId: string }[], status: "approved"|"rejected", reason: string } | { ok: false, status: number, message: string }}
 */
export function validateBulkApproveRequest(body) {
  const form = body?.form != null ? String(body.form).trim() : "";
  if (!form) {
    return { ok: false, status: 400, message: FIELD_REQUIRED("form") };
  }

  const status = body?.status;
  if (status !== "approved" && status !== "rejected") {
    return { ok: false, status: 400, ...sentence("invalidApprovalStatus") };
  }

  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (status === "rejected" && !reason) {
    return { ok: false, status: 400, ...sentence("rejectReasonRequired") };
  }

  if (!Array.isArray(body?.items) || body.items.length === 0) {
    return { ok: false, status: 400, ...sentence("noItemsToApprove") };
  }
  if (body.items.length > BULK_APPROVE_MAX) {
    return { ok: false, status: 400, ...sentence("bulkApproveMax", { n: BULK_APPROVE_MAX }) };
  }

  const items = [];
  const seen = new Set();
  for (const item of body.items) {
    const rowId = item?.rowId != null ? String(item.rowId).trim() : "";
    const fieldId = item?.fieldId != null ? String(item.fieldId).trim() : "";
    if (!rowId || !fieldId) {
      return {
        ok: false,
        status: 400,
        ...sentence("rowAndFieldRequired"),
      };
    }
    const key = `${rowId}:${fieldId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ rowId, fieldId });
  }

  if (items.length === 0) {
    return { ok: false, status: 400, ...sentence("noItemsToApprove") };
  }

  return { ok: true, form, items, status, reason };
}
