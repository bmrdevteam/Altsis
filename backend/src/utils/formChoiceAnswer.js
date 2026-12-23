/**
 * 고르는 칸(객관식·드롭다운)의 값이 선택지에 있는지, 숫자 칸이 숫자인지(#2613).
 * 기록 표의 칸 고치기가 글자 칸으로 열려 선택지에 없는 답이 저장됐다. 화면도 고르는 칸을 열지만 서버가 마지막으로 막는다.
 * 빈 값은 「비움」이라 받는다.
 */
const CHOICE = new Set(["select", "radio"]);
const NUMBER = new Set(["number"]);

/** @returns {string} 오류 문장. 없으면 "" */
export const choiceAnswerError = (fields, data) => {
  if (!data || typeof data !== "object") return "";
  for (const field of fields || []) {
    const key = String(field?._id ?? "");
    if (!(key in data)) continue;
    const value = data[key];
    if (value === null || value === undefined || value === "") continue;
    if (CHOICE.has(field.type) && Array.isArray(field.options) && field.options.length && !field.options.includes(String(value))) {
      return `${field.label || "항목"}: 선택지에 없는 답입니다.`;
    }
    if (NUMBER.has(field.type) && !Number.isFinite(Number(value))) return `${field.label || "항목"}: 숫자를 넣어 주세요.`;
  }
  return "";
};
