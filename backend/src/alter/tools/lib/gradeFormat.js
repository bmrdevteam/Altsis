/**
 * 학기 등록의 학년·반 표기(#1093). 화면은 "1학년"·"1반"처럼 단위를 붙여 저장하는데,
 * Alter가 "3"만 저장하면 표와 출력 문서의 표기가 어긋났다. 이 학기 기존 값의 표기를 따라 맞춘다.
 */

const DIGITS = /^\d+$/;

/** 이 학기 기존 값이 단위를 붙여 쓰는가. 값이 하나도 없으면 화면처럼 붙인다. */
export const usesUnit = (values, unit) => {
  const filled = values.map((value) => String(value ?? "").trim()).filter(Boolean);
  if (!filled.length) return true;
  const withUnit = filled.filter((value) => value.endsWith(unit)).length;
  return withUnit * 2 >= filled.length;
};

/** 숫자만이거나 숫자+단위인 값을 이 학기 표기로. "1-2"·"A반" 같은 다른 모양은 그대로 둔다. */
export const fitUnit = (value, unit, withUnit) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const bare = text.endsWith(unit) ? text.slice(0, -unit.length).trim() : text;
  if (!DIGITS.test(bare)) return text;
  return withUnit ? `${bare}${unit}` : bare;
};

/** 카드·결과 문장: 단위가 이미 있으면 다시 붙이지 않는다("1학년학년" 방지). */
export const unitText = (value, unit) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return /\d$/.test(text) ? `${text}${unit}` : text;
};
