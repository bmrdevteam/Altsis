/**
 * 쓰기 도구의 입력 검증 실패를 한국어 한 문장으로 바꾼다. 스키마가 직접 적어 둔 문구는
 * 그대로 쓰고, zod 기본 문구(영문)는 어느 인자가 왜 틀렸는지로 다시 쓴다. 이 문장은
 * 모델이 인자를 고쳐 다시 부르는 데 쓰이고, 사용자에게도 그대로 보일 수 있다.
 */

import { reshapeArgs } from "./argShape.js";

const HANGUL_RE = /[가-힣]/;

const TYPE_HINT = {
  string: "글자여야 합니다",
  number: "숫자여야 합니다",
  int: "정수여야 합니다",
  boolean: "참/거짓이어야 합니다",
  array: "목록이어야 합니다",
  object: "객체여야 합니다",
  date: "날짜여야 합니다",
};

/** 크기 제한을 어겼을 때의 말: 숫자는 작다/크다, 목록은 적다/많다, 글자는 짧다/길다. */
const SIZE_WORD = {
  number: ["작습니다", "큽니다"],
  int: ["작습니다", "큽니다"],
  array: ["적습니다", "많습니다"],
  set: ["적습니다", "많습니다"],
};

const UNIT = { string: "자", array: "개", set: "개" };

const nameOf = (issue) =>
  (Array.isArray(issue?.path) ? issue.path : [])
    .filter((part) => typeof part === "string" || typeof part === "number")
    .join(".");

const bound = (issue, key, word) => {
  const limit = issue?.[key];
  if (typeof limit !== "number" && typeof limit !== "bigint") return "";
  return `(${word} ${limit}${UNIT[issue.origin] || ""})`;
};

const describe = (issue) => {
  const name = nameOf(issue);
  const subject = name ? `${name} 값` : "입력";
  switch (issue?.code) {
    case "invalid_type": {
      if (/received undefined$/.test(String(issue.message || ""))) {
        return name ? `${name} 값이 필요합니다.` : "입력이 필요합니다.";
      }
      const hint = TYPE_HINT[issue.expected];
      const asText = ["array", "object"].includes(issue.expected) && String(issue.message || "").endsWith("received string");
      return `${subject}의 종류가 올바르지 않습니다${hint ? `(${hint}${asText ? ", 글자로 받음" : ""})` : ""}.`;
    }
    case "invalid_value": {
      const values = Array.isArray(issue.values) ? issue.values.map(String) : [];
      return values.length
        ? `${subject}은 ${values.join(", ")} 가운데 하나여야 합니다.` // 조사 고정: "값"·"입력"
        : `${subject}이 올바르지 않습니다.`; // 조사 고정: "값"·"입력"
    }
    case "too_small":
      return `${subject}이 너무 ${(SIZE_WORD[issue.origin] || ["짧습니다"])[0]}${bound(issue, "minimum", "최소")}.`; // 조사 고정: "값"·"입력"
    case "too_big":
      return `${subject}이 너무 ${(SIZE_WORD[issue.origin] || ["", "깁니다"])[1]}${bound(issue, "maximum", "최대")}.`; // 조사 고정: "값"·"입력"
    case "invalid_format":
      return `${subject}의 형식이 올바르지 않습니다.`;
    case "unrecognized_keys": {
      const keys = Array.isArray(issue.keys) ? issue.keys.map(String) : [];
      return keys.length ? `쓸 수 없는 인자입니다: ${keys.join(", ")}.` : "쓸 수 없는 인자가 있습니다.";
    }
    default:
      return `${subject}이 올바르지 않습니다.`; // 조사 고정: "값"·"입력"
  }
};

export const describeInputIssue = (error) => {
  const issue = error?.issues?.[0];
  if (!issue) return "입력이 올바르지 않습니다.";
  const own = String(issue.message || "");
  if (HANGUL_RE.test(own)) return own;
  return describe(issue);
};

const RESHAPE_TURNS = 4;
/**
 * 쓰기 도구 입력을 읽되, 틀린 것이 도구에 없는 인자나 빠져도 되는 칸의 잘못된 선택 값뿐이면 그 칸만 빼고 읽는다(#1927).
 * 2026-12-19 regress rg-steps-board-three: 「비공개 보드를 만들고…」에 모델이 manage_board에 없는 공개 여부 값을 넣어
 * INVALID_INPUT으로 돌아왔고, 다시 부를 때 남은 일(next_steps)까지 빼서 카드 뒤 단계가 사라졌다.
 * 뺀 칸은 기본값으로 카드를 만들고(카드는 저장할 값을 그대로 보이고 사용자가 누름), 모델에게만 무엇을 뺐는지 알린다(note).
 * 빈 글자로 보낸 칸도 뺀다(2026-12-27 teacher18: 시작·공개 칸 때문에 되돌아와 카드 하나에 모델을 두 번 불렀다). 지우려고 비웠을 수
 * 있으니 넣지 않았다고 알린다. 꼭 있어야 하는 칸이면 전처럼 거절한다.
 * @returns {{ success: true, data: object, note: string } | { success: false, error: unknown }}
 */
export const parseLenient = (schema, given) => {
  // 목록을 읽어야 그 안의 틀린 칸이 보이므로 고칠 곳이 없을 때까지 몇 번 읽는다(lib/argShape.js).
  let input = given;
  const asked = schema.safeParse(given);
  let first = asked;
  for (let turn = 0; turn < RESHAPE_TURNS && !first.success; turn += 1) {
    const next = reshapeArgs(first.error?.issues, input);
    if (!next) break;
    input = next;
    first = schema.safeParse(input);
  }
  if (first.success) return { success: true, data: first.data, note: "" };
  // 글을 쉼표 목록으로 읽어도 맞지 않으면 그 글이 왔다는 처음 까닭을 알린다.
  const sent = given?.[first.error?.issues?.[0]?.path?.[0]];
  if (typeof sent === "string" && !["[", "{"].includes(sent.trim()[0])) [input, first] = [given, asked];
  const issues = first.error?.issues || [];
  const top = (issue) => (Array.isArray(issue.path) ? issue.path.length : 0) <= 1;
  const blank = (key) => typeof input?.[key] === "string" && !input[key].trim();
  const droppable = (issue) => ["unrecognized_keys", "invalid_value"].includes(issue.code) || (issue.path?.length === 1 && blank(issue.path[0]));
  if (!issues.length || !issues.every((issue) => top(issue) && droppable(issue))) return first;
  const dropped = issues.flatMap((issue) => (issue.code === "unrecognized_keys" ? (issue.keys || []).map(String) : [String(issue.path?.[0] ?? "")])).filter(Boolean);
  if (!dropped.length) return first;
  const kept = Object.fromEntries(Object.entries(input || {}).filter(([key]) => !dropped.includes(key)));
  const again = schema.safeParse(kept);
  if (!again.success) return first;
  const empty = dropped.filter(blank);
  const shown = dropped
    .filter((key) => !blank(key))
    .map((key) => `${key}=${JSON.stringify(input[key])}`.slice(0, 60))
    .join(", ");
  return {
    success: true,
    data: again.data,
    note: [
      shown && `이 도구가 받지 않는 값은 빼고 카드를 만들었습니다(${shown}). 사용자가 그것을 원했다면 이 카드로는 되지 않으니 답에서 그대로 밝히세요.`,
      empty.length && `비워 보낸 칸(${empty.join(", ")})은 바꾸지 않았습니다. 사용자가 그 값을 지워 달라고 했을 때만 이 카드로는 지워지지 않는다고 밝히세요.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
};
