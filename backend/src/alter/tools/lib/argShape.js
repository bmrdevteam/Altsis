/**
 * 모델이 목록·객체 칸을 글자로(「[{…}]」) 보내거나, 하나뿐인 목록을 객체로 보낸 인자를 제 꼴로 되돌린다.
 * 2026-12-26 forms 8차 tf-recalc: 고친 기안의 document가 목록이 아니라는 거절이 세 번 이어져 새 카드가 나오지 않았다(#2967과 같은 증상).
 * 참/거짓을 글자("true")로 보낸 것도 같다(create_activity의 publish가 여덟 번 되돌아왔다).
 * 「2027-01-06T15:00」처럼 날짜와 시각 사이에 T를 넣은 것은 빈칸으로 바꾼다(시간대가 붙은 순간은 벽시계 글이 아니라 그대로 둔다).
 * 스키마가 그 칸이 틀렸다고 한 곳만 고친다. 글을 받는 칸은 JSON처럼 생겼어도 그대로다.
 */
const parsed = (text) => {
  // 도구 인자 읽기(modelText.js)가 「\n」을 이미 줄바꿈으로 풀었으면 글자 값 안의 줄바꿈이 JSON을 깨뜨린다.
  for (const one of [text, text.replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t")]) {
    try {
      return JSON.parse(one);
    } catch {
      /* 다음 꼴로 읽어 본다 */
    }
  }
  return undefined;
};

const shaped = (value, expected) => {
  if (expected === "boolean") return { true: true, false: false }[String(value).trim().toLowerCase()];
  const read = typeof value === "string" ? parsed(value.trim()) : value;
  if (!read || typeof read !== "object") return undefined;
  if (expected === "array") return Array.isArray(read) ? read : [read];
  return Array.isArray(read) ? undefined : read;
};

const WALL_CLOCK_T = /^(\d{4}-\d{2}-\d{2})T(\d{1,2}:\d{2})(?::00(?:\.0+)?)?$/;
const reshaped = (value, issue) => {
  if (issue.code === "invalid_type" && ["array", "object", "boolean"].includes(issue.expected)) return shaped(value, issue.expected);
  if (issue.code !== "invalid_format" || typeof value !== "string") return undefined;
  const clock = WALL_CLOCK_T.exec(value.trim());
  return clock ? `${clock[1]} ${clock[2]}` : undefined;
};

/** @returns {object | null} 고친 인자. 고칠 곳이 없으면 null. */
export const reshapeArgs = (issues, input) => {
  const out = { ...input };
  let changed = false;
  for (const issue of issues || []) {
    const key = issue?.path?.[0];
    if (issue?.path?.length !== 1) continue;
    const value = reshaped(out[key], issue);
    if (value === undefined) continue;
    out[key] = value;
    changed = true;
  }
  return changed ? out : null;
};
