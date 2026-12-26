/**
 * AI가 쓴 칸(블록)을 정한 모양으로 읽는다. 문서 스타일과 홈페이지가 함께 쓴다.
 * 모양은 표(KINDS)로 적고, 그리는 것은 화면이 한다. 모르는 칸과 값은 버리므로 AI가 쓴 태그나 색이 화면에 닿지 않는다.
 */
import { maskSensitiveText } from "../../aiSafety.js";
import { NUMBER_MASK } from "../../aiAlterPublic.js";

const MARKS = [NUMBER_MASK, "[개인정보]", "[연락처]", "[이메일]"];
const list = (value) => (Array.isArray(value) ? value : []);

/** 글 하나. need면 비었을 때 그 칸을 버린다. lines면 줄바꿈과 이어진 빈칸(써넣을 자리)을 남긴다. */
export const text = (max, { need = false, lines = false } = {}) => (raw) => {
  const whole = typeof raw === "string" || typeof raw === "number" ? String(raw) : "";
  const clean = (lines ? whole.replace(/[^\S\n]/g, " ").replace(/\n{2,}/g, "\n") : whole.replace(/\s+/g, " ")).trim().slice(0, max);
  return clean || !need ? clean : null;
};

/** 같은 모양이 여럿. 빈 것은 빼고, 하나도 없으면 그 칸을 버린다. */
export const many = (read, max) => (raw) => {
  const items = list(raw).map(read).filter((item) => item !== null && item !== "").slice(0, max);
  return items.length ? items : null;
};

/** 이름과 값의 짝 */
export const pair = (label, value) => (raw) => {
  const [name, said] = [text(label, { need: true })(raw?.[0]), text(value, { lines: true })(raw?.[1])];
  return Array.isArray(raw) && name ? [name, said] : null;
};

/** 정한 칸만 읽는다. 꼭 있어야 하는 칸이 비면 null */
export const shape = (fields) => (raw) => {
  const read = Object.entries(fields).map(([key, field]) => [key, field(raw?.[key])]);
  return read.some(([, value]) => value === null) ? null : Object.fromEntries(read.filter(([, value]) => value !== ""));
};

/** 칸 하나를 읽는다. 쓸 수 없으면 null */
export const readBlock = (kinds, raw) => {
  const read = Object.hasOwn(kinds, raw?.kind) ? kinds[raw.kind](raw) : null;
  return read && { kind: raw.kind, ...read };
};

/** 칸들. places는 남은 칸이 처음 몇 번째였는지(0부터) */
export const readBlocks = (kinds, raw, max) => {
  const read = list(raw).slice(0, max).map((block) => ({ kind: String(block?.kind ?? "").slice(0, 20), block: readBlock(kinds, block) }));
  return {
    blocks: read.flatMap(({ block }) => block ?? []),
    places: read.flatMap(({ block }, at) => (block ? [at] : [])),
    problems: read.flatMap(({ kind, block }, at) => (block ? [] : [`${at + 1}번째 칸(${kind || "이름 없음"})`])),
  };
};

/** 칸에 든 글 전부 */
export const textsOf = (value) => {
  if (typeof value === "string") return [value];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, inner]) => (key === "kind" ? [] : textsOf(inner)));
};

const mapTexts = (value, change) => {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map((inner) => mapTexts(inner, change));
  return value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, mapTexts(inner, change)])) : value;
};

/** 받은 글에 없는 전화번호와 메일은 가린다. 학교가 준 연락처는 그대로 둔다. */
export const hideStrangeContacts = (value, known) =>
  mapTexts(value, (said) => said.split(/(\s+)/).map((word) => (known.includes(word) ? word : maskSensitiveText(word).text)).join(""));

/** 가려서 보낸 값이 답에 들었는가. 이 글이 들어가면 원래 값이 지워진다. */
export const hasHidden = (value) => textsOf(value).some((said) => MARKS.some((mark) => said.includes(mark)));

const numbersIn = (value) => (String(value).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((found) => found.replace(/,/g, ""));

/** 「오후 1시」를 「13:00」으로 옮겨 적은 시각은 지어낸 수가 아니다. */
const withoutKnownClocks = (said, seen) =>
  said.replace(/(\d{1,2})(?::(\d{2})|시)/g, (clock, hour, minute = "00") => {
    const hourKnown = [Number(hour), Number(hour) - 12].some((one) => seen.has(String(one)));
    return hourKnown && (minute === "00" || seen.has(minute)) ? "" : clock;
  });

/** 받은 글에 없는 수. 한 자리 수는 글에서 세어 나온 것이 많아 뺀다. */
export const strangeNumbers = (value, known) => {
  const seen = new Set(numbersIn(known));
  return [...new Set(textsOf(value).flatMap((said) => numbersIn(withoutKnownClocks(said, seen))))].filter((found) => found.length > 1 && !seen.has(found)).slice(0, 8);
};
