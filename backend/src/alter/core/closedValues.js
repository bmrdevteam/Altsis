/**
 * 도구 입력의 값이 스키마가 정한 보기(enum·literal·참거짓)인가, 자유 글인가. No domain imports.
 *
 * 보기 값은 코드가 정한 낱말이라 남이 쓴 글이 실릴 수 없고, 자유 글(제목·본문·대상 이름)은 모델이 읽은 글을 옮겼을 수 있다.
 * 남이 쓴 글을 읽은 턴의 쓰기 막기(tools/lib/externalGuard.js)와 그 판단기(routing/writeJudge.js)가 이 구분을 쓴다.
 * 전에는 값의 꼴(영어 소문자만이면 보기)로 짐작해, 띄어쓰기를 뺀 영어 소문자 문장이 보기로 읽혔다(#2727).
 * zod 스키마의 def만 읽는다(zod를 import하지 않는다).
 */

/** optional·default·nullable을 벗긴 안쪽 스키마. */
const innerOf = (schema) => {
  let one = schema;
  for (let depth = 0; depth < 4 && one?.def?.innerType; depth += 1) one = one.def.innerType;
  return one || null;
};

/** 이 값이 이 스키마가 정한 보기 가운데 하나인가. */
export const isClosedValue = (schema, value) => {
  const one = innerOf(schema);
  const type = one?.def?.type;
  if (type === "boolean") return typeof value === "boolean";
  if (type === "enum") return typeof value === "string" && Array.isArray(one.options) && one.options.includes(value);
  if (type === "literal") return Array.isArray(one.def.values) && one.def.values.includes(value);
  return false;
};

/** 입력 맨 위 칸 가운데 보기 값만: [{ key, value, about(그 칸의 설명, 코드에 적힌 글) }]. */
export const closedFields = (schema, input) => {
  const shape = innerOf(schema)?.shape;
  if (!shape || !input || typeof input !== "object") return [];
  return Object.keys(shape)
    .filter((key) => input[key] !== undefined && isClosedValue(shape[key], input[key]))
    .map((key) => ({ key, value: String(input[key]), about: String(shape[key]?.description || innerOf(shape[key])?.description || "") }));
};

/** 입력 맨 위 칸 가운데 보기가 아닌 값을 채운 칸의 이름(스키마에 있는 칸만). 값은 돌려주지 않는다: 이름은 코드가 정한 글이다. */
export const filledFreeKeys = (schema, input) => {
  const shape = innerOf(schema)?.shape;
  if (!shape || !input || typeof input !== "object") return [];
  const empty = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
  return Object.keys(shape).filter((key) => !empty(input[key]) && !isClosedValue(shape[key], input[key]));
};

/** 입력 안의 글 값 가운데 보기가 아닌 것(자유 글) 전부. 스키마를 모르는 자리의 글은 자유 글로 본다. */
export const freeTexts = (schema, value, found = []) => {
  const one = innerOf(schema);
  if (typeof value === "string") {
    if (!isClosedValue(one, value)) found.push(value);
  } else if (Array.isArray(value)) {
    value.forEach((item) => freeTexts(one?.def?.type === "array" ? one.def.element : null, item, found));
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) freeTexts(one?.def?.type === "object" ? one.shape?.[key] : null, item, found);
  }
  return found;
};
