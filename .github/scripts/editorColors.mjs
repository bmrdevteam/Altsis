/**
 * 에디터 화면 색 래칫. 노드 기본 모듈만 쓴다.
 * 에디터 틀(도구 모음·창·표 손잡이)의 색은 style/variables.scss의 CSS 변수만 쓴다(CLAUDE.md 「Never hardcode colors」).
 * 색 값을 바로 쓰면 테마 6종 가운데 일부에서만 맞고, 편집기마다 색이 조금씩 달라진다.
 * 파일마다 바로 쓴 색 수를 세어 늘지 못하게 한다. 줄이는 것은 언제나 된다.
 */

/** 검사 대상: 글 에디터와 양식 에디터의 스타일 파일. */
export const isEditorStyle = (file) =>
  /^frontend\/src\/(components\/markdown|editor)\/.*\.(scss|css)$/.test(String(file || ""));

const stripComments = (text) =>
  String(text || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");

/** var(--이름, 대체값)의 대체값은 변수가 없을 때만 쓰이므로 세지 않는다. 괄호 짝을 맞춰 var(...) 전체를 지운다. */
const stripVarFallbacks = (text) => {
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (!text.startsWith("var(", i)) {
      out += text[i];
      i += 1;
      continue;
    }
    let depth = 0;
    let end = i + 3;
    for (; end < text.length; end += 1) {
      if (text[end] === "(") depth += 1;
      else if (text[end] === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    out += "var()";
    i = end + 1;
  }
  return out;
};

const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const FUNCTION = /\b(?:rgba?|hsla?)\(/g;

/** 글 안에서 바로 쓴 색 수(#hex, rgb(), hsl()). */
export const countDirectColors = (text) => {
  const source = stripVarFallbacks(stripComments(text));
  return (source.match(HEX) || []).length + (source.match(FUNCTION) || []).length;
};

/**
 * 기준선과 견준다. 기준선에 없는 파일은 0에서 시작한다.
 * @returns {{errors: string[], shrunk: string[]}}
 */
export const checkEditorColors = (counts, baseline) => {
  const errors = [];
  const shrunk = [];
  for (const [file, count] of Object.entries(counts)) {
    const allowed = baseline.files?.[file] ?? 0;
    if (count > allowed) {
      errors.push(`${file}: 바로 쓴 색이 ${allowed}곳에서 ${count}곳으로 늘었습니다. CSS 변수(var(--…))를 쓰세요.`);
    } else if (count < allowed) {
      shrunk.push(`${file}: ${allowed} → ${count}`);
    }
  }
  return { errors, shrunk };
};

/** 줄어든 파일만 낮춘 기준선. 올리지 않는다. 사라진 파일과 0이 된 파일은 뺀다. */
export const lowerEditorColorBaseline = (counts, baseline) => {
  const files = {};
  for (const [file, allowed] of Object.entries(baseline.files || {})) {
    if (!(file in counts)) continue;
    const next = Math.min(allowed, counts[file]);
    if (next > 0) files[file] = next;
  }
  return { ...baseline, files };
};
