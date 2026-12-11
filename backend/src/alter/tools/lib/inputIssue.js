/**
 * 쓰기 도구의 입력 검증 실패를 한국어 한 문장으로 바꾼다. 스키마가 직접 적어 둔 문구는
 * 그대로 쓰고, zod 기본 문구(영문)는 어느 인자가 왜 틀렸는지로 다시 쓴다. 이 문장은
 * 모델이 인자를 고쳐 다시 부르는 데 쓰이고, 사용자에게도 그대로 보일 수 있다.
 */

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
      return `${subject}의 종류가 올바르지 않습니다${hint ? `(${hint})` : ""}.`;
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
