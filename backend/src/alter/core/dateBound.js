/**
 * 「4월 19일(월)까지 받습니다. 4월 19일(월) 이후에는 받지 않습니다」는 19일이 두 쪽에 다 들어 어긋난다(2026-12-29 ch-22d, 세 판 모두).
 * 같은 날을 「까지」로 받은 글이고 그 뒤가 안 한다는 말이면 「…이 지나면」으로 바꾼다. 문서에 까지가 있고 답에만 이후가 있으면 문서를 함께 준다. No domain imports.
 */
const AFTER = " 이후에는";
const PASSED = "이 지나면";
const UNTIL = "까지";
const NOT = "않";
const DAY_END = /\d{1,2}\p{L}\s?\d{1,2}\p{L}(?:\(\p{L}\))?$/u;

export const clearDeadline = (text, seen = "") => {
  const parts = String(text || "").split(AFTER);
  if (parts.length === 1) return text;
  const all = `${text}\n${seen}`;
  return parts.slice(1).reduce((out, rest) => {
    const day = out.match(DAY_END)?.[0];
    const clause = rest.split(/[.\n]/)[0];
    return `${out}${day && all.includes(`${day}${UNTIL}`) && clause.includes(NOT) ? PASSED : AFTER}${rest}`;
  }, parts[0]);
};
