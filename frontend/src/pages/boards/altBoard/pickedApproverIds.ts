import type { TAltFormField } from "types/altForm";
import { normalizeApprovalValue } from "utils/approvalLine";

/** 응답의 결재 칸에 이미 고른 사람 */
export const pickedApproverIds = (
  data: Record<string, any> | undefined,
  fields: TAltFormField[]
): string[] =>
  fields
    .filter((field) => field.type === "approval")
    .flatMap((field) => normalizeApprovalValue(data?.[field._id], field)?.steps ?? [])
    .map((step) => step.approver?.userId ?? "")
    .filter(Boolean);
