/**
 * 문서 이름에 든 값을 고친 본문에 맞춘다. No domain imports.
 * 논제를 「교복을 없애야 한다」로 바꿔도 이름은 「… 진행안 - 학교 매점에서 탄산음료를 팔지 말아야 한다」로 남았다(2026-12-29 ch-49a 여섯 판 모두).
 * 고칠 때는 앞 문서의 이름을 그대로 넘기라고 하고, edit_document에는 이름 칸이 없어서다. 수(「8차시」)는 core/titleCount.js가 맡는다.
 */
const SPLIT = /\s+[-–—|]\s+|:\s*|[()]/;
const TOP = /^#[ \t]+.*$/m;
const MIN_VALUE = 4;
const MAX_VALUE = 60;
const SCHOOL_YEAR = "학년도"; // 고친 본문에서 빠져도 그 문서의 학년도는 그대로다
const LABEL_END = /[:|]\s*$/;

const plain = (text) => String(text || "").replace(/\*\*/g, "");
const bodyOf = (text) => plain(text).replace(TOP, "");

/** 「논제: 옛 값」 줄이 새 본문에서 어떤 값이 되었는가. 말머리가 같은 줄만 본다. 못 찾으면 "". */
const nowValue = (value, before, after) => {
  const now = after.split("\n");
  for (const line of before.split("\n")) {
    const at = line.indexOf(value);
    const head = at < 1 ? "" : line.slice(0, at);
    if (!LABEL_END.test(head)) continue;
    const tail = line.slice(at + value.length);
    const same = now.find((one) => one.startsWith(head) && one.endsWith(tail) && one.length > head.length + tail.length);
    const next = same ? same.slice(head.length, same.length - tail.length).trim() : "";
    if (next && next.length <= MAX_VALUE && !next.includes("|")) return next;
  }
  return "";
};

/**
 * 앞 본문에 있던 이름 속 값이 새 본문에서 사라졌으면 새 값으로 바꾼다. 새 값을 모르는데 괄호 안의 수(「(1인당 203,500원)」)면 그 괄호를 뺀다.
 * 본문의 큰 제목도 함께 바꾼다. 바꿀 것이 없으면 받은 그대로.
 */
export const revaluedTitle = ({ title, content }, prior) => {
  if (!prior) return { title, content };
  const before = bodyOf(prior);
  const after = bodyOf(content);
  let out = { title: String(title || ""), content };
  for (const value of out.title.split(SPLIT).map((one) => one.trim())) {
    if (value.length < MIN_VALUE || value.endsWith(SCHOOL_YEAR) || !before.includes(value) || after.includes(value)) continue;
    const next = nowValue(value, before, after);
    const bracket = new RegExp(`\\s*\\(${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)`);
    const swap = (text) => (next ? text.replace(value, () => next) : /\d/.test(value) ? text.replace(bracket, "") : text);
    out = { title: swap(out.title), content: out.content.replace(TOP, swap) };
  }
  return out;
};
