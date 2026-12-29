/**
 * 평가 양식의 항목 견주기. 평가 값은 항목 이름(label)에 저장되므로, 값을 쓴 항목이 이름·유형·권한까지
 * 그대로 있으면 나머지 항목을 더하거나 고치거나 지워도 이미 쓴 평가는 달라지지 않는다.
 */
import { isDeepStrictEqual } from "node:util";
import { evaluationAuthOf } from "../utils/evaluationForm.js";

const authFlags = (auth = {}) => ({
  edit: { student: auth.edit?.student === true, teacher: auth.edit?.teacher === true },
  view: { student: auth.view?.student === true, teacher: auth.view?.teacher === true },
});

/** 빠진 기본값을 채운 항목. 예전 자료에는 auth·combineBy가 없을 수 있다. */
const plainItem = (item) => ({
  type: item.type || "input",
  options: item.type === "select" ? (item.options || []).map(String) : [],
  combineBy: item.combineBy || "term",
  authOption: item.authOption || "editByTeacher",
  auth: authFlags(item.auth ?? evaluationAuthOf(item.authOption)),
});

/**
 * @param {Object[]} current - 지금 양식
 * @param {Object[]} next - 새 양식
 * @param {Set<string>} written - 값을 쓴 항목 이름
 * @returns {boolean} 값을 쓴 항목이 새 양식에 그대로 있는지
 */
export const keepsWrittenItems = (current, next, written) => {
  const nextByLabel = new Map((next || []).map((item) => [item?.label, item]));
  return (current || [])
    .filter((item) => written.has(item.label))
    .every((item) => {
      const kept = nextByLabel.get(item.label);
      return Boolean(kept) && isDeepStrictEqual(plainItem(item), plainItem(kept));
    });
};
