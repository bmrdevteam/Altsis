/**
 * 한 줄에 늘어놓은 수와 그 줄의 합계(「응급처치 5차시, 마음 건강 4차시, …, 영양 2차시 (합계 17차시)」)를 견준다. No domain imports.
 * 「영양을 한 차시로 줄여」에 표와 본문은 1차시로 고치고 머리 줄만 2차시로 남아 합이 18이 됐다(2026-12-28 chain1 ch-15c, 여러 판).
 * 모든 조각이 「이름 수+단위」 꼴이고 단위가 합계와 같을 때만 본다(없는 잘못을 만들지 않는다).
 */
const TOTAL_WORDS = "합계|모두|총".split("|");
const PART = /^[^\d]*\p{L}[^\d]*?(\d[\d,]*)\s*(\p{L}{1,3})$/u;
const SAID = /^\s*(\d[\d,]*)\s*(\p{L}{1,3})/u;
const SEPARATOR = /,(?!\d{3})|·|\+/;
const MIN_PARTS = 3;
const number = (text) => Number(text.replace(/,/g, ""));

const readLine = (line) => {
  if (line.trim().startsWith("|")) return null; // 표는 tableSums·unitSums가 본다
  for (const word of TOTAL_WORDS) {
    const at = line.lastIndexOf(word);
    const said = at > 0 ? SAID.exec(line.slice(at + word.length)) : null;
    if (!said) continue;
    const head = line.slice(0, at).replace(/[^\p{L}\p{N}]+$/u, "");
    const parts = head.slice(head.lastIndexOf(":") + 1).split(SEPARATOR).map((piece) => PART.exec(piece.trim()));
    if (parts.length < MIN_PARTS || parts.some((m) => !m || !said[2].startsWith(m[2]))) continue;
    const sum = parts.reduce((all, m) => all + number(m[1]), 0);
    return { line: line.trim().slice(0, 160), said: number(said[1]), sum };
  }
  return null;
};

/** @returns {{ line: string, said: number, sum: number }[]} 합이 어긋난 줄. */
export const wrongListSums = (text) => String(text || "").split("\n").map(readLine).filter((row) => row && row.sum !== row.said);

export const wrongListLines = (rows) => rows.map((row) => `- 줄: ${row.line} / 늘어놓은 수를 더한 값 ${row.sum}, 적힌 합계 ${row.said}`);
