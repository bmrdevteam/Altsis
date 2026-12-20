/**
 * 기안문(docResponse) 작성 칸이 요구하는 사실 가운데 요청에 없는 것(2026-12-20 「앞당겨 만들기」 재시험).
 *
 * 처음에는 초안 모델이 스스로 「빠진 사실이 있는가」를 판정하게 했지만, 같은 프롬프트의 「FIELD 블록만 출력」 규칙에 밀려
 * 시험 서버에서 한 번도 묻지 않았다(「병원비 기안문 만들어줘」 → 「(추후 기재)」 초안, 약 10 Alt). 날짜·금액처럼 글자로
 * 확인되는 사실은 코드가 칸 이름과 요청 글을 견주어 판정한다. 그러면 묻는 턴은 모델을 부르지 않는다.
 * 사진 자료가 붙은 요청은 사진에 사실이 있을 수 있어 이 판정을 쓰지 않는다(그때는 모델이 묻기 규칙으로 판정).
 */
import { resolveDocResponseSlots } from "./formResponseSlots.js";

const MAX_ITEMS = 5;
const PLACEHOLDER_RE = /\([^()\n]{1,40}\)/g;
const SLOT_WORDS_RE = /\s*(?:작성|입력|기입|내용|본문)\s*/g;
/** 신청·작성한 날은 오늘이라 묻지 않는다. */
const FILED_DAY_RE = /(?:기안|작성|신청|제출|등록|보고|결재)\s*(?:일|일자|날짜)|요일/;
const DATE_NEED_RE = /일시|날짜|일자|기간|[가-힣]{1,4}일$/;
const AMOUNT_NEED_RE = /금액|비용|액수|예산|단가|합계|총액|[가-힣]{1,3}(?:비|금)$/;
const DATE_SAID_RE =
  /\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}|(?<![\d,])\d{1,2}[./]\d{1,2}(?![\d,])|\d{1,2}\s*일\s*(?:부터|까지|에|~)|오늘|내일|모레|어제|그제|(?:이번|다음|지난)\s*주|[월화수목금토일]요일/;
const AMOUNT_SAID_RE = /\d[\d,.]*\s*(?:원|만|천)|[일이삼사오육칠팔구십백천만]+\s*원|무료|무상/;

/** 칸 바로 앞 셀(표의 항목 이름)과 칸 자체 이름. */
const slotLabel = (text, slot) => {
  const lineStart = text.lastIndexOf("\n", slot.start - 1) + 1;
  const before = text.slice(lineStart, slot.start).replace(PLACEHOLDER_RE, " ");
  const cells = before.split(/\||<\/t[dh]>/i).map((cell) => cell.replace(/<[^>]*>/g, " ").replace(/[*#>:\s\d.]+/g, " ").trim());
  const cell = cells.filter(Boolean).pop() || "";
  const own = String(slot.label || "").replace(SLOT_WORDS_RE, " ").trim();
  return { cell, own };
};

const needOf = (name) => {
  if (!name || FILED_DAY_RE.test(name)) return "";
  if (AMOUNT_NEED_RE.test(name)) return "amount";
  if (DATE_NEED_RE.test(name)) return "date";
  return "";
};

/**
 * @param {string[]} bases 기안문 칸의 바탕 글(양식 원본)
 * @param {string} said 요청·자료·지금 응답 글
 * @returns {string[] | null} 물을 사실 이름(칸 이름), 없으면 null
 */
export const missingDocFacts = (bases = [], said = "") => {
  const text = String(said || "");
  const has = { date: DATE_SAID_RE.test(text), amount: AMOUNT_SAID_RE.test(text) };
  const items = [];
  for (const base of bases) {
    const doc = String(base || "");
    for (const slot of resolveDocResponseSlots(doc)) {
      const { cell, own } = slotLabel(doc, slot);
      const kind = needOf(own) || needOf(cell);
      const name = needOf(own) ? own : cell;
      if (kind && !has[kind] && name && !items.includes(name)) items.push(name);
    }
  }
  return items.length ? items.slice(0, MAX_ITEMS) : null;
};
