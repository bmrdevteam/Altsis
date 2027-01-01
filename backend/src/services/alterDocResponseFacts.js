/**
 * 기안문(docResponse) 작성 칸이 요구하는 사실 가운데 요청에 없는 것(2026-12-20 「앞당겨 만들기」 재시험).
 *
 * 처음에는 초안 모델이 스스로 「빠진 사실이 있는가」를 판정하게 했지만, 같은 프롬프트의 「FIELD 블록만 출력」 규칙에 밀려
 * 시험 서버에서 한 번도 묻지 않았다(「병원비 기안문 만들어줘」 → 「(추후 기재)」 초안, 약 10 Alt). 날짜·금액처럼 글자로
 * 확인되는 사실은 코드가 칸 이름과 요청 글을 견주어 판정한다. 그러면 묻는 턴은 모델을 부르지 않는다.
 * 사진 자료가 붙은 요청은 사진에 사실이 있을 수 있어 이 판정을 쓰지 않는다(그때는 모델이 묻기 규칙으로 판정).
 */
import { resolveDocResponseSlots } from "./formResponseSlots.js";
import { mentionedDates } from "../alter/core/koDates.js";
import { askFirstReply } from "./alterFormResponseAsk.js";

const MAX_ITEMS = 5;
const PLACEHOLDER_RE = /\([^()\n]{1,40}\)/g;
/** 신청·작성한 날은 오늘이라 묻지 않는다. */
const FILED_DAY_RE = /(?:기안|작성|신청|제출|등록|보고|결재)\s*(?:일|일자|날짜)|요일/;
/** 칸 이름이 요구하는 값: 금액(…비·…금 포함)인가 날짜(…일 포함)인가. */
const NEED_RE = /(?<amount>금액|비용|액수|예산|단가|합계|총액|[가-힣]{1,3}(?:비|금)$)|(?<date>일시|날짜|일자|기간|[가-힣]{1,4}일$)/;
/** 요청에 금액 값이 있는가(숫자·한자어 수 + 원, 무료). 날짜 값은 core/koDates.js mentionedDates가 읽는다. */
/** 공문 날짜 꼴 「2026. 12. 18.」(mentionedDates가 읽지 않는 꼴). */
const DOTTED_DATE_RE = /(?<![\d.])\d{4}\.\s*\d{1,2}\.\s*\d{1,2}(?!\d)/;
const AMOUNT_SAID_RE = /\d[\d,.]*\s*(?:원|만|천)|[일이삼사오육칠팔구십백천만]+\s*원|무료|무상/;

/** 칸 바로 앞 셀(표의 항목 이름)과 칸 자체 이름(「(일시 입력)」 → 일시). */
const slotLabel = (text, slot) => {
  const lineStart = text.lastIndexOf("\n", slot.start - 1) + 1;
  const before = text.slice(lineStart, slot.start).replace(PLACEHOLDER_RE, " ");
  const cells = before.split(/\||<\/t[dh]>/i).map((cell) => cell.replace(/<[^<>]*>/g, " ").replace(/[*#>:\s\d.]+/g, " ").trim());
  return { cell: cells.filter(Boolean).pop() || "", own: String(slot.label || "").trim().split(/\s+/)[0] || "" };
};

const needOf = (name) => {
  if (!name || FILED_DAY_RE.test(name)) return "";
  const m = NEED_RE.exec(name);
  return m?.groups?.amount ? "amount" : m?.groups?.date ? "date" : "";
};

/**
 * @param {string[]} bases 기안문 칸의 바탕 글(양식 원본)
 * @param {string} said 요청·자료·지금 응답 글
 * @param {Date} [now]
 * @returns {string[] | null} 물을 사실 이름(칸 이름), 없으면 null
 */
export const missingDocFacts = (bases = [], said = "", now = new Date()) => {
  const text = String(said || "");
  const has = { date: DOTTED_DATE_RE.test(text) || mentionedDates(text, now).length > 0, amount: AMOUNT_SAID_RE.test(text) };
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

const letters = (value) => String(value || "").replace(/<[^<>]*>/g, "").replace(/[^\p{L}\p{N}]/gu, "");
/**
 * 이미 쓴 글을 다듬는가(빈 양식 원본이 그대로 든 칸은 아니다). 다듬는 말에는 새 사실이 필요 없다.
 * 「금액: 225000」이 적힌 기안을 다듬어 달라는데 금액을 되물었다(2026-12-26 스킬 측정).
 */
export const reworksDoc = (writeMode, template, current) =>
  writeMode === "refine" && Boolean(letters(current)) && letters(current) !== letters(template);

const isImage = (item) => item?.kind === "image" || String(item?.mimeType || "").startsWith("image/");

/**
 * 응답 화면 문맥(pageContext)으로 먼저 묻기. 모델을 부르기 전 문맥 단계(formResponseDraftTarget)가 쓴다:
 * 에이전트 모드·「응답」 모드 모두 이 단계를 지나므로, 묻는 턴은 모델 호출 없이 끝난다(#2291: 묻는 턴에 3 Alt).
 * 사진 자료가 있으면(사진에 날짜·금액이 있을 수 있음) 보지 않는다.
 * @param {string[]} [slots] 말에 내용이 하나도 없을 때 함께 물을 칸 이름(양식 차례). 제목은 Alter가 짓고, 쓰는 날은 오늘이다.
 * @returns {null | { text: string, ask: object }}
 */
export const pageFactsAsk = (page = {}, said = "", stated = [], slots = []) => {
  const fields = Array.isArray(page.fields) ? page.fields : [];
  if ([...(page.attachments || []), ...(page.carriedImages || [])].some(isImage)) return null;
  const filled = page.responses || page.currentResponses || {};
  const bases = fields.filter((f) => String(f?.type || "") === "docResponse" && !reworksDoc(page.writeMode, f.template, filled[f.fieldId])).map((f) => String(f.template || ""));
  const current = JSON.stringify([filled, fields.map((f) => f?.currentValue ?? "")]);
  const told = (Array.isArray(stated) ? stated : []).map((item) => String(item || "").trim()).filter(Boolean);
  const missing = missingDocFacts(bases, `${said}\n${current}`) || [];
  const whole = missing.length ? slots.filter((name) => name !== "제목" && !FILED_DAY_RE.test(name)) : [];
  const gaps = [...new Set([...whole, ...missing, ...told])].slice(0, MAX_ITEMS);
  return gaps.length ? askFirstReply(gaps, page.formTitle || page.title || page.label || "") : null;
};
