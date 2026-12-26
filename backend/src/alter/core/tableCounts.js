/**
 * 표의 갈래(충족·미달)를 센 수와 글에 적은 수를 견준다. No domain imports.
 * 표는 미달이 다섯 줄인데 첫 문장은 「6명 충족, 4명 미달」이었다(2026-12-26 teacher 11차 tc-doc-service). 교사는 첫 문장을 먼저 믿는다.
 * 한 줄이 그 열의 갈래마다 수를 하나씩 말하고 그 합이 표의 줄 수와 같을 때만 견준다. 일부만 말한 수(「미달 학생 2명은」)는 다른 뜻일 수 있다.
 */
import { isTableRow, tablesIn } from "./tableSums.js";

const UNITS = "명개건권팀";
const COUNT = /(\d+)\s*(\S)/g;
const MIN_ROWS = 4;
const MAX_KINDS = 4;
const REACH = 16;

const kindsOf = ({ head, rows }) =>
  head.flatMap((_, at) => {
    if (at === 0 || rows.length < MIN_ROWS) return [];
    const cells = rows.map((row) => row[at] || "");
    const kinds = [...new Set(cells)];
    const words = kinds.every((kind) => kind.length >= 2 && kind.length <= 8 && !/\d/.test(kind));
    return words && kinds.length >= 2 && kinds.length <= MAX_KINDS ? [{ total: rows.length, counts: new Map(kinds.map((kind) => [kind, cells.filter((cell) => cell === kind).length])) }] : [];
  });

/** 이 줄이 갈래마다 말한 수. 하나라도 없으면 null */
const saidIn = (line, counts) => {
  const numbers = [...line.matchAll(COUNT)].filter((m) => UNITS.includes(m[2])).map((m) => ({ n: Number(m[1]), from: m.index, to: m.index + m[0].length }));
  const said = new Map();
  let rest = line;
  for (const kind of [...counts.keys()].sort((a, b) => b.length - a.length)) {
    const at = rest.indexOf(kind);
    if (at < 0) return null;
    rest = rest.slice(0, at) + " ".repeat(kind.length) + rest.slice(at + kind.length);
    const before = numbers.filter((one) => one.to <= at && at - one.to <= REACH).pop();
    const after = numbers.find((one) => one.from >= at + kind.length && one.from - at - kind.length <= REACH);
    said.set(kind, { before: before?.n, after: after?.n });
  }
  return said;
};

/** @returns {{ kind: string, said: number, real: number }[]} */
export const wrongTableCounts = (text) => {
  const lines = String(text || "").split("\n").filter((line) => !isTableRow(line));
  return tablesIn(text).flatMap(kindsOf).flatMap(({ total, counts }) => {
    for (const line of lines) {
      const said = saidIn(line, counts);
      if (!said) continue;
      const reads = ["before", "after"]
        .map((side) => [...said].map(([kind, one]) => ({ kind, said: one[side], real: counts.get(kind) })))
        .filter((read) => read.every((one) => Number.isFinite(one.said)) && read.reduce((sum, one) => sum + one.said, 0) === total);
      if (!reads.length || reads.some((read) => read.every((one) => one.said === one.real))) continue;
      return reads[0].filter((one) => one.said !== one.real);
    }
    return [];
  });
};

export const wrongCountLines = (wrong) => wrong.map((one) => `- 표에서 「${one.kind}」 줄은 ${one.real}개인데 글에는 ${one.said}라고 적음`);
