/**
 * 발표의 쪽 수와 표에 비워 둘 사람 자리처럼, 초안을 받자마자 셀 수 있는 부탁한 수.
 * 「여덟 장으로 맞춰 줘」에 아홉 쪽, 「학생 다섯 명 자리는 비워 두고」에 빈 줄 여섯을 냈다(2026-12-28 chain2 ch-17c·ch-22d).
 */
import { countOf } from "../../core/askedShape.js";

const PAGE_UNITS = new Set(["장", "쪽", "페이지", "슬라이드"]);
const TO = "로";
const TO_AFTER_FINAL = "으로";
const SIZED = "짜리";
const MOVE = "옮";
const PEOPLE = "명";
const SEAT = "자리";
const EMPTY = "비워";
const wordsOf = (text) => String(text || "").replace(/(\d)(?=\p{L})/gu, "$1 ").split(/[\s,·]+/).filter(Boolean);
const only = (counts) => (new Set(counts).size === 1 ? counts[0] : 0);

/** 「여덟 장으로」·「8쪽짜리」의 수. 「3쪽을 고쳐 줘」·「한 장 더」·「2쪽으로 옮겨 줘」는 발표 전체의 수가 아니다. 없거나 여럿이면 0 */
export const askedPages = (request) =>
  only(
    String(request || "").split(/[.!?\n]+/).filter((one) => !one.includes(MOVE)).flatMap((sentence) => {
      const words = wordsOf(sentence);
      return words.flatMap((word, i) => {
        const sized = word.indexOf(SIZED);
        const unit = sized > 0 ? word.slice(0, sized) : [TO_AFTER_FINAL, TO].filter((one) => word.endsWith(one)).map((one) => word.slice(0, -one.length)).find((one) => PAGE_UNITS.has(one));
        const n = PAGE_UNITS.has(unit) ? countOf(words[i - 1]) : 0;
        return n >= 2 ? [n] : [];
      });
    })
  );
/** 쪽 수가 다르면 다시 쓰게 할 말, 맞거나 정하지 않았으면 "" */
export const pagesMiss = (request, real) => {
  const asked = askedPages(request);
  return asked && asked !== real ? `부탁한 쪽 수는 ${asked}쪽인데 이 답대로면 ${real}쪽입니다. 부탁한 내용은 모두 남기고, 덜 중요한 쪽을 합치거나 나눠 꼭 ${asked}쪽으로 맞추세요.` : "";
};

/** 「학생 다섯 명 자리는 비워 두고」의 수. 없으면 0 */
export const askedSeats = (request) =>
  only(
    String(request || "").split(/[.!?\n]+/).filter((one) => one.includes(EMPTY)).flatMap((sentence) => {
      const words = wordsOf(sentence);
      return words.flatMap((word, i) => (word === PEOPLE && words[i + 1]?.startsWith(SEAT) && countOf(words[i - 1]) ? [countOf(words[i - 1])] : []));
    })
  );
const isFormula = (value) => String(value).startsWith("=");
const isEmpty = (value) => value === null || value === undefined || value === "" || isFormula(value);
/** 시트의 쪽(rows)에 빈 사람 자리가 부탁한 수와 다르면 그 까닭들. 빈 줄이 없거나 사이 띄우기 한 줄뿐인 쪽은 보지 않는다. */
export const seatsMiss = (request, pages) => {
  const asked = askedSeats(request);
  if (!asked) return [];
  return pages.flatMap(({ name, rows }) => {
    const real = rows.filter((row) => row.every(isEmpty)).length;
    return real > 1 && real !== asked ? [`「${name}」 비워 둘 자리는 ${asked}줄인데 빈 줄이 ${real}줄입니다. 만점·안내 줄과 따로 세어 ${asked}줄로 맞추세요.`] : [];
  });
};
