/**
 * 활동 문항 종류(type) 읽기. 모델·바깥 AI가 적은 종류 이름이 화면 이름과 다르면 문항이 통째로 빠지던 것을
 * (2026-12-20 1a 휴대폰 확인: 선택지 문항 하나가 조용히 사라짐) 흔한 다른 이름은 화면 이름으로 바꾸고,
 * 모르는 이름은 보기가 있으면 「하나 고르기」, 없으면 「짧은 답」으로 읽는다. 빠뜨리지 않는다.
 */

export const ACTIVITY_FIELD_TYPES = new Set([
  "text",
  "textarea",
  "number",
  "date",
  "multiDate",
  "time",
  "file",
  "select",
  "multiSelect",
  "checkbox",
  "radio",
  "userSelect",
  "rating",
  "scale",
  "counter",
  "approval",
  "circulation",
  "link",
  "content",
  "docResponse",
  "aiChat",
  "signature",
  "drawing",
  "location",
]);

/** 다른 이름 → 화면 이름. 열쇠는 소문자로 띄어쓰기·-·_ 를 뺀 모양(모델 출력 정규화). */
const OTHER_NAMES = new Map(
  Object.entries({
    radio: "multiplechoice singlechoice choice mcq radiobutton 객관식 하나고르기 단일선택",
    checkbox: "checkboxes multipleselect multichoice multipleanswer 복수선택 여럿고르기 다중선택",
    text: "shortanswer shorttext string input 단답 단답형 짧은답",
    textarea: "paragraph longanswer longtext essay 서술형 긴답 장문",
    select: "dropdown 드롭다운",
    content: "heading section description info notice 안내",
    number: "integer numeric 숫자",
    scale: "linearscale likert 척도",
    rating: "stars 별점",
  }).flatMap(([type, names]) => names.split(" ").map((name) => [name, type]))
);
const EXACT = new Map([...ACTIVITY_FIELD_TYPES].map((type) => [type.toLowerCase(), type]));

const keyOf = (value) => String(value ?? "").toLowerCase().replace(/[\s_-]+/g, "");

/**
 * 문항 하나의 종류.
 * @returns {{ type: string, guessed: boolean }} guessed: 적힌 이름이 화면 이름이 아니었다
 */
export const readActivityFieldType = (field = {}) => {
  const raw = String(field?.type ?? "").trim();
  if (ACTIVITY_FIELD_TYPES.has(raw)) return { type: raw, guessed: false };
  const key = keyOf(raw);
  const known = EXACT.get(key) || OTHER_NAMES.get(key);
  if (known) return { type: known, guessed: true };
  const hasOptions = Array.isArray(field?.options) && field.options.some((o) => String(o ?? "").trim());
  return { type: hasOptions ? "radio" : "text", guessed: true };
};
