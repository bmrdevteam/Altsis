import { TApprovalLineStepDef } from "types/altForm";

/**
 * 그룹에서 온 단계를 양식의 결재선(line)에 놓는다. 그룹은 「지정」 자리만 대신하고 「고정」 승인자는 제자리에 남는다.
 * 지정 자리가 없으면 고정 단계 앞에 놓는다. 서버(backend utils/approvalGroup.js)와 같은 규칙이다.
 */
export const placeGroupSteps = (line: TApprovalLineStepDef[], picks: TApprovalLineStepDef[]): TApprovalLineStepDef[] => {
  const fixed = line.filter((s) => s.mode === "fixed");
  const before = Math.max(line.findIndex((s) => s.mode === "pick"), 0);
  return [...fixed.slice(0, before), ...picks, ...fixed.slice(before)].map((s, order) => ({ ...s, order }));
};

/** 새로 불러온 그룹을 놓을 때: 고정 승인자가 그룹에도 있으면 고정 단계에서 한 번만 결재한다. */
export const placeNewGroupSteps = (line: TApprovalLineStepDef[], picks: TApprovalLineStepDef[]): TApprovalLineStepDef[] => {
  const fixedIds = new Set(line.filter((s) => s.mode === "fixed").map((s) => s.approver?.userId));
  return placeGroupSteps(line, picks.filter((s) => !s.approver?.userId || !fixedIds.has(s.approver.userId)));
};
