/**
 * 「금145,000원(금일십사만오천원)」의 한글 금액을 숫자에서 만든다. 결재 문서의 두 금액이 다르면 반려된다.
 * 문서 도구·결재 양식·마지막 손질(agent/outputCheck.js)이 함께 쓴다: 도구가 맞춰 둔 뒤 검토 모델이 새로 쓴 줄에
 * 「금1,191,000원(금일백구십일만원)」이 들어갔다(2026-12-26 teacher 8차 측정).
 */
const DIGITS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const PLACES = ["", "십", "백", "천"];
const UNITS = ["", "만", "억", "조"];
/** 0도 읽어 쓴 「금이십공만삼천칠백원」까지 한글 금액으로 본다. 몰라보면 틀린 금액이 그대로 결재에 오른다. */
const ZERO_LETTERS = "공영";
const AMOUNT_LETTERS = new Set([...DIGITS, ...PLACES, ...UNITS, ...ZERO_LETTERS].filter(Boolean));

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

const GOLD = "금";
const WON = "원";
const EVEN = "정";
const AMOUNT_WITH_WORDS = /(?<![\d,])(\d[\d,]*)(\s?)(\D)(\s?\(\s?)([^()\d]{2,42})\)/g;

/** 괄호 안이 한글 금액이면 앞뒤 말(금·원·정)과 함께 나눈다. 금액이 아니면(「(부가세 포함 원)」) null. */
const amountParts = (inner) => {
  const text = inner.replace(/\s/g, "");
  const lead = text.startsWith(GOLD) ? GOLD : "";
  const tail = [WON + EVEN, WON].find((one) => text.endsWith(one));
  if (!tail) return null;
  const words = text.slice(lead.length, -tail.length);
  return words && [...words].every((letter) => AMOUNT_LETTERS.has(letter)) ? { lead, tail } : null;
};

/** 거꾸로 적은 「금 이백육십삼만원(2,063,000원)」. 「금」이 붙은 것만 본다: 「한 명에 이만원(60,000원)」은 두 금액이 서로 다른 값이다. */
const WORDS_FIRST = /(^|[^\p{L}\d])(\p{L}\s?)([^\s()\d]{2,42})(\s?\(\s?)(\d[\d,]*)(\s?)(\D)(\s?)\)/gu;
const wordsFirst = (text) =>
  text.replace(WORDS_FIRST, (whole, before, gold, words, open, digits, gap, unit, close) => {
    const parts = gold.trim() === GOLD && unit === WON && amountParts(words);
    return parts ? `${before}${gold}${hangulAmount(digits.replace(/,/g, ""))}${parts.tail}${open}${digits}${gap}${unit}${close})` : whole;
  });

/** 숫자 금액 뒤 괄호의 한글 금액을 숫자에서 다시 만든다. */
export const amountWords = (value) =>
  wordsFirst(String(value || "")).replace(AMOUNT_WITH_WORDS, (whole, digits, gap, unit, open, inner) => {
    const parts = unit === WON && amountParts(inner);
    return parts ? `${digits}${gap}${unit}${open}${parts.lead}${hangulAmount(digits.replace(/,/g, ""))}${parts.tail})` : whole;
  });
