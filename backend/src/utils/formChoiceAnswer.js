import { sentence } from "../messages/sentences.js";
/**
 * 고르는 칸(객관식·드롭다운)의 값이 선택지에 있는지, 숫자 칸이 숫자인지(#2613).
 * 기록 표의 칸 고치기가 글자 칸으로 열려 선택지에 없는 답이 저장됐다. 화면도 고르는 칸을 열지만 서버가 마지막으로 막는다.
 * 빈 값은 「비움」이라 받는다.
 */
const CHOICE = new Set(["select", "radio"]);
const NUMBER = new Set(["number"]);

/** @returns {{ message: string, code: string, params?: object }|""} 오류(응답 본문). 없으면 "" */
export const choiceAnswerError = (fields, data) => {
  if (!data || typeof data !== "object") return "";
  for (const field of fields || []) {
    const key = String(field?._id ?? "");
    if (!(key in data)) continue;
    const value = data[key];
    if (value === null || value === undefined || value === "") continue;
    if (CHOICE.has(field.type) && Array.isArray(field.options) && field.options.length && !field.options.includes(String(value))) {
      return field.label ? sentence("choiceNotInOptions", { label: field.label }) : sentence("choiceNotInOptionsUnnamed");
    }
    if (NUMBER.has(field.type) && !Number.isFinite(Number(value))) return field.label ? sentence("numberRequired", { label: field.label }) : sentence("numberRequiredUnnamed");
  }
  return "";
};
