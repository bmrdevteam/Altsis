/**
 * 정원(카운터 칸 최대 인원)이 찬 활동(#2625). 응답 화면의 카운터 검사(altSheetRows create)와 같은 셈:
 * 낸 응답 행 수(반려된 응답은 뺀다)가 최대 인원 이상이면 마감. 활동 목록이 「추가 제출 가능」 대신 마감으로 보이게 한다.
 */
import { responseRowFilter } from "./preRegSlots.js";

/** 활동의 가장 작은 카운터 정원, 없으면 null */
export const counterLimitOf = (form) => {
  const limits = (form.fields || []).filter((f) => f.type === "counter" && Number(f.validation?.maxCount) > 0).map((f) => Number(f.validation.maxCount));
  return limits.length ? Math.min(...limits) : null;
};

/**
 * 정원을 차지하는 응답: 낸 응답 가운데 결재에서 반려된 것은 뺀다(utils/approvalLine.js isApprovalRejected와 같은 판정).
 * 정원은 낼 때마다 새로 세므로 반려하면 곧바로 한 자리가 난다. 정원을 세거나 보이는 곳은 모두 이 조건을 쓴다.
 */
export const capacityRowFilter = (form) => {
  const rejected = (form.fields || [])
    .filter((f) => f.type === "approval")
    .flatMap(({ _id }) => [{ [`data.${_id}.overallStatus`]: "rejected" }, { [`data.${_id}.overallStatus`]: null, [`data.${_id}.status`]: "rejected" }]);
  return { ...responseRowFilter(form), ...(rejected.length ? { $nor: rejected } : {}) };
};

/** 정원이 찬 활동 id 묶음 */
export const fullCounterFormIds = async (Rows, forms) => {
  const limited = (forms || []).filter((form) => counterLimitOf(form));
  if (!limited.length) return new Set();
  const counts = await Rows.aggregate([
    { $match: { $or: limited.map((form) => ({ form: form._id, ...capacityRowFilter(form) })) } },
    { $group: { _id: "$form", count: { $sum: 1 } } },
  ]);
  const byForm = new Map(counts.map((c) => [String(c._id), c.count]));
  return new Set(limited.filter((form) => (byForm.get(String(form._id)) || 0) >= counterLimitOf(form)).map((form) => String(form._id)));
};
