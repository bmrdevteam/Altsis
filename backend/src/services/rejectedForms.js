/**
 * 활동 목록: 내가 낸 응답이 반려돼 새로 낼 수 있는 활동.
 * 카드가 「제출완료」로 남으면 다시 내야 하는 줄 모른다. 응답 화면이 새 제출을 받아 주는 규칙(spentRows)과 같게 가린다.
 */
import { spentRows } from "./sheetRowDraft.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";

const approvalFieldsOf = (form) => (form.fields || []).filter((f) => f.type === "approval");

/**
 * @param {import("mongoose").Model} Rows
 * @param {Object[]} forms
 * @param {Set<string>} submittedIds 내가 낸 응답이 있는 활동 id. 이 가운데 결재가 있고 한 번만 내는 활동의 결재 값만 읽는다
 * @returns {Promise<Set<string>>}
 */
export const rejectedFormIds = async (Rows, forms, userId, submittedIds) => {
  const asked = (forms || []).filter(
    (form) => submittedIds.has(String(form._id)) && !form.settings?.allowMultipleResponses && approvalFieldsOf(form).length
  );
  if (!asked.length) return new Set();
  const paths = asked.flatMap((form) => approvalFieldsOf(form).map((f) => `data.${f._id}`));
  const rows = await Rows.find({ form: { $in: asked.map((f) => f._id) }, _respondent: userId, ...submittedSheetRowFilter() })
    .select(["form", "isDraft", ...new Set(paths)].join(" "))
    .lean();
  return new Set(
    asked
      .filter((form) => {
        const mine = rows.filter((row) => String(row.form) === String(form._id));
        return mine.length > 0 && spentRows(form, mine).length === 0;
      })
      .map((form) => String(form._id))
  );
};
