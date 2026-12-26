/**
 * 「금145,000원(금일십사만오천원)」의 한글 금액을 숫자에서 만든다. 결재 문서의 두 금액이 다르면 반려된다.
 * 문서 도구·결재 양식·마지막 손질(agent/outputCheck.js)이 함께 쓴다: 도구가 맞춰 둔 뒤 검토 모델이 새로 쓴 줄에
 * 「금1,191,000원(금일백구십일만원)」이 들어갔다(2026-12-26 teacher 8차 측정).
 */
const DIGITS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const PLACES = ["", "십", "백", "천"];
const UNITS = ["", "만", "억", "조"];
const AMOUNT_LETTERS = new Set([...DIGITS, ...PLACES, ...UNITS].filter(Boolean));

/** 145000 → 「일십사만오천」. */
export const hangulAmount = (value) => {
  const digits = String(Math.trunc(Math.abs(Number(value) || 0)));
  if (digits === "0") return "영";
  let out = "";
  for (let end = digits.length, unit = 0; end > 0; end -= 4, unit += 1) {
    const group = digits.slice(Math.max(0, end - 4), end);
    const words = [...group].map((digit, i) => (digit === "0" ? "" : DIGITS[Number(digit)] + PLACES[group.length - 1 - i])).join("");
    if (words) out = words + UNITS[unit] + out;
  }
  return out;
};

const AMOUNT_WORDS = /(금\s?)?(?<![\d,])(\d[\d,]*)(\s?원\s?\(\s?)(금\s?)?([^()\d]{2,40})원(정?)\s?\)/g;
const isAmountWords = (text) => [...text.replace(/\s/g, "")].every((letter) => AMOUNT_LETTERS.has(letter));

/** 숫자 금액 뒤 괄호의 한글 금액을 숫자에서 다시 만든다. 괄호 안이 금액이 아니면(「(부가세 포함 원)」) 둔다. */
export const amountWords = (value) =>
  String(value || "").replace(AMOUNT_WORDS, (whole, lead, digits, middle, inner, words, tail) => {
    if (!lead && !isAmountWords(words)) return whole;
    const right = hangulAmount(digits.replace(/,/g, ""));
    if (lead) return `금${digits}원(금${right}원${tail})`;
    return `${digits}${middle}${inner || ""}${right}원${tail})`;
  });
