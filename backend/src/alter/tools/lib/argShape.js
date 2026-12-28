/**
 * 모델이 목록·객체 칸을 글자로(「[{…}]」) 보내거나, 하나뿐인 목록을 객체로 보낸 인자를 제 꼴로 되돌린다.
 * 2026-12-26 forms 8차 tf-recalc: 고친 기안의 document가 목록이 아니라는 거절이 세 번 이어져 새 카드가 나오지 않았다(#2967과 같은 증상).
 * 참/거짓을 글자("true")로 보낸 것도 같다(create_activity의 publish가 여덟 번 되돌아왔다).
 * 「2027-01-06T15:00」처럼 날짜와 시각 사이에 T를 넣은 것은 빈칸으로 바꾼다(시간대가 붙은 순간은 벽시계 글이 아니라 그대로 둔다).
 * 스키마가 그 칸이 틀렸다고 한 곳만 고친다. 글을 받는 칸은 JSON처럼 생겼어도 그대로다.
 */
const CLOSES = { "{": "}", "[": "]" };
/**
 * 글자 값 안의 큰따옴표를 벗기지 않았거나 끝 괄호가 모자라거나 남는 JSON을 바로잡는다.
 * 닫는 따옴표는 뒤에 쉼표·쌍점·닫는 괄호·글의 끝이 오는 것만이다.
 */
const mended = (text) => {
  const open = [];
  let out = "";
  let inText = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inText) {
      if (ch === "\\") {
        out += ch + (text[i + 1] ?? "");
        i += 1;
      } else if (ch === '"') {
        inText = !/^\s*(?:[,:}\]]|$)/.test(text.slice(i + 1));
        out += inText ? '\\"' : ch;
      } else out += ch;
      continue;
    }
    if (ch === '"') inText = true;
    if (CLOSES[ch]) open.push(CLOSES[ch]);
    if (ch === "}" || ch === "]") {
      if (open[open.length - 1] !== ch) continue; // 남는 괄호
      open.pop();
    }
    out += ch;
    if (!open.length && (ch === "}" || ch === "]")) break;
  }
  return inText ? text : out + open.reverse().join(""); // 글자 값 가운데서 끊긴 것은 되살리지 않는다
};

const parsed = (text) => {
  // 도구 인자 읽기(modelText.js)가 「\n」을 이미 줄바꿈으로 풀었으면 글자 값 안의 줄바꿈이 JSON을 깨뜨린다.
  const flat = text.replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t");
  for (const read of [() => text, () => flat, () => mended(text), () => mended(flat)]) {
    try {
      return JSON.parse(read());
    } catch {
      /* 다음 꼴로 읽어 본다 */
    }
  }
  return undefined;
};

/** 「최실장, 한마루」처럼 쉼표로 적은 목록. 「1,000원」의 쉼표는 자르지 않는다. */
const listed = (text) => {
  const items = text.split(/,\s+|,(?!\d)|\n/).map((one) => one.trim()).filter(Boolean);
  return items.length ? items : undefined;
};

/** 이름만 적은 결재자 「최실장」·「교감: 한마루」. 결재자 칸에서만 읽는다. */
const PEOPLE = "approvers";
const onePerson = (text, where) => {
  if (where !== PEOPLE || !text.trim()) return undefined;
  const [step, ...name] = text.split(/[:：]/).map((one) => one.trim());
  return name.length ? { step, person: name.join(" ") } : { person: step };
};

const shaped = (value, expected, where) => {
  if (expected === "boolean") return { true: true, false: false }[String(value).trim().toLowerCase()];
  if (expected === "string") return ["number", "boolean"].includes(typeof value) ? String(value) : undefined;
  if (expected === "array" && typeof value === "string" && !/^[[{]/.test(value.trim())) return listed(value);
  if (expected === "object" && typeof value === "string" && !value.trim().startsWith("{")) return onePerson(value, where);
  const read = typeof value === "string" ? parsed(value.trim()) : value;
  if (!read || typeof read !== "object") return undefined;
  if (expected === "array") return Array.isArray(read) ? read : [read];
  return Array.isArray(read) ? undefined : read;
};

const WALL_CLOCK_T = /^(\d{4}-\d{2}-\d{2})T(\d{1,2}:\d{2})(?::00(?:\.0+)?)?$/;
const reshaped = (value, issue) => {
  if (issue.code === "invalid_type" && ["array", "object", "boolean", "string"].includes(issue.expected)) return shaped(value, issue.expected, issue.path[issue.path.length - 2]);
  if (issue.code !== "invalid_format" || typeof value !== "string") return undefined;
  const clock = WALL_CLOCK_T.exec(value.trim());
  return clock ? `${clock[1]} ${clock[2]}` : undefined;
};

/** 깊은 칸(document[0].slot)도 고친다. 길이 없으면 그대로. */
const putAt = (node, [key, ...rest], change) => {
  if (!node || typeof node !== "object" || !(key in node)) return node;
  const next = rest.length ? putAt(node[key], rest, change) : change(node[key]);
  if (next === undefined || next === node[key]) return node;
  if (Array.isArray(node)) return node.map((one, i) => (i === key ? next : one));
  return { ...node, [key]: next };
};

/** @returns {object | null} 고친 인자. 고칠 곳이 없으면 null. */
export const reshapeArgs = (issues, input) => {
  let out = input;
  for (const issue of issues || []) if (issue?.path?.length) out = putAt(out, issue.path, (value) => reshaped(value, issue));
  return out === input ? null : out;
};
