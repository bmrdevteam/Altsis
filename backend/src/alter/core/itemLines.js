/**
 * 공문의 「가. 나. 다.」 항목을 한 줄에 하나씩 보이게 한다. No domain imports.
 * 마크다운은 이 번호를 목록으로 읽지 않아 줄바꿈 하나로 이은 항목이 화면에서 한 문단으로 붙고,
 * 그 아래 네 칸 들여 쓴 「1)」은 회색 코드 상자가 된다(2026-12-30 deC1 협조 공문을 그려 보고 찾음).
 */
const ORDER = "가나다라마바사아자차카타파하";
const FENCE = "```";
const DEEP = /^ {4,}(?=\d{1,2}\) )/;

/** 줄이 항목이면 몇째인지(0부터), 아니면 -1. */
const orderOf = (line) => {
  const text = line.trimStart();
  return text[1] === "." && text[2] === " " ? ORDER.indexOf(text[0]) : -1;
};

export const spaceItems = (text) => {
  const out = [];
  let code = false;
  let last = -1;
  for (const line of String(text || "").split("\n")) {
    if (line.trimStart().startsWith(FENCE)) code = !code;
    const at = code ? -1 : orderOf(line);
    const item = at >= 0 && (at === 0 || at === last + 1); // 차례대로 온 것만 항목이다
    if (item && out.length && out.at(-1).trim()) out.push("");
    if (item) last = at;
    out.push(!code && last >= 0 ? line.replace(DEEP, "   ") : line);
  }
  return out.join("\n");
};
