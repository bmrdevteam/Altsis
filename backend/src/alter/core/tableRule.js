/**
 * 표의 머리와 구분 줄(|---|)의 칸 수를 맞춘다. No domain imports.
 * 고친 턴에 열을 더하고 구분 줄은 그대로 두어, 화면에 표가 아니라 막대 글이 줄줄이 보였다(2026-12-29 ch-19a·22b, 연습 판의 2%).
 * 다음 줄도 머리와 칸 수가 같을 때만 고친다: 머리가 틀린 표는 어느 쪽이 맞는지 알 수 없다.
 */
const RULE_LINE = /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*(:?-{2,}:?\s*)?$/;
const FENCE = "```";
const cellsOf = (line) => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/);

export const evenTableRules = (text) => {
  const lines = String(text || "").split("\n");
  let code = false;
  return lines
    .map((line, i) => {
      if (line.trimStart().startsWith(FENCE)) code = !code;
      const head = lines[i - 1] || "";
      if (code || !RULE_LINE.test(line) || !head.includes("|")) return line;
      const rule = cellsOf(line);
      const size = cellsOf(head).length;
      if (size === rule.length || size < 2 || cellsOf(lines[i + 1] || "").length !== size) return line;
      const marks = Array.from({ length: size }, (_, at) => (rule[at] || "---").trim());
      return `| ${marks.join(" | ")} |`;
    })
    .join("\n");
};
