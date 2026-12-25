/**
 * 모델이 쓴 계산 코드의 글 손질과 오류 글(services/codeSandboxWorker.js). 코드를 돌리지 않는 순수 함수만 둔다.
 */

/**
 * 따옴표 문자열 안에 그대로 들어온 줄바꿈을 \\n으로 바꾼다. 도구 인자는 JSON이라 모델이 "\\n"을 한 겹만 적으면
 * 코드에는 진짜 줄바꿈이 되어 split("\\n") 같은 줄이 문법 오류가 됐다(2026-12-26 실무 측정).
 */
export const bareNewlinesEscaped = (code) => {
  const text = String(code || "");
  let out = "";
  let quote = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") {
        out += ch + (text[i + 1] ?? "");
        i += 1;
        continue;
      }
      if (ch === quote) quote = "";
      out += ch === "\n" && quote && quote !== "`" ? "\\n" : ch;
      continue;
    }
    if (ch === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) {
      const line = text[i + 1] === "/";
      const found = text.indexOf(line ? "\n" : "*/", i + 2);
      const end = found < 0 ? text.length : found + (line ? 0 : 2);
      out += text.slice(i, end);
      i = end - 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    out += ch;
  }
  return out;
};

const PYTHON = /^[ \t]*(?:def \w+\(.*\).*:|import \w+|from \w+ import |elif .+:|else:|(?:for|if|while|with) .+:)[ \t]*(?:#.*)?$|"""|\b(?:len|str|sum|sorted|range|enumerate)\(|\bprint\(f["']|\blambda \w/m;
/** 파이썬으로 쓴 코드인가. 자바스크립트가 오류를 냈을 때만 본다. */
export const looksLikePython = (code) => PYTHON.test(String(code || ""));

/** 오류 객체 → 모델이 바로 고칠 수 있는 글: 무엇이, 몇째 줄 어느 글에서. */
export const errorText = (error, code) => {
  const said = error && typeof error === "object" ? `${error.name || "Error"}: ${error.message || ""}` : String(error);
  const at = Number(/calc\.js:(\d+)/.exec(error?.stack || "")?.[1]) || 0;
  const line = at ? String(code || "").split("\n")[at - 1]?.trim() : "";
  return `${said.slice(0, 300)}${line ? ` (${at}째 줄: ${line.slice(0, 160)})` : ""}`;
};
