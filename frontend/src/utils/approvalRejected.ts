/**
 * 결재에서 반려로 끝난 응답인지. 서버 utils/approvalLine.js의 isApprovalRejected와 같은 규칙이다.
 * @module utils/approvalRejected
 */
import { TAltFormField } from "types/altForm";
import { normalizeApprovalValue } from "./approvalLine";

type TRow = { isDraft?: boolean; data?: Record<string, any> | null };

export const isApprovalRejected = (
  row: TRow | null | undefined,
  fields: Pick<TAltFormField, "type" | "_id" | "approvalLine">[] | undefined
): boolean =>
  !!row &&
  !row.isDraft &&
  (fields || []).some(
    (field) => field?.type === "approval" && normalizeApprovalValue(row.data?.[field._id], field)?.overallStatus === "rejected"
  );
