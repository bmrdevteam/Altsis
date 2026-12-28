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
const SUPPOSE = "다면";
const SWAP = "바꾸면";
const SWAPPED = "바뀌면";
/** 「요리로 바꾸면 요리 4명, 목공 2명이 됩니다」는 표와 다른 것이 맞다(of-messy-table에서 세 번 틀렸다고 보았다). */
const supposes = (one) => one.includes(SUPPOSE) || one.includes(SWAP) || one.includes(SWAPPED);

const kindsOf = ({ head, rows }) =>
  head.flatMap((_, at) => {
    if (at === 0 || rows.length < MIN_ROWS) return [];
    const cells = rows.map((row) => row[at] || "");
    const kinds = [...new Set(cells)];
    const words = kinds.every((kind) => kind.length >= 2 && kind.length <= 8 && !/\d/.test(kind));
    return words && kinds.length >= 2 && kinds.length <= MAX_KINDS ? [{ total: rows.length, counts: new Map(kinds.map((kind) => [kind, cells.filter((cell) => cell === kind).length])) }] : [];
  });

/** 이 줄에서 갈래마다 앞이나 뒤(side)에 붙여 말한 수들. 「20시간 이상이면 충족으로 봤고, 6명이 충족, 4명이 미달」처럼 같은 낱말이 먼저 나올 수 있어 자리마다 모은다. */
const saidIn = (line, counts, side) => {
  const numbers = [...line.matchAll(COUNT)].filter((m) => UNITS.includes(m[2])).map((m) => ({ n: Number(m[1]), from: m.index, to: m.index + m[0].length }));
  let rest = line;
  return [...counts.keys()].sort((a, b) => b.length - a.length).map((kind) => {
    const said = new Set();
    for (let at = rest.indexOf(kind); at >= 0; at = rest.indexOf(kind)) {
      const end = at + kind.length;
      rest = rest.slice(0, at) + " ".repeat(kind.length) + rest.slice(end);
      const near = side === "before" ? numbers.filter((one) => one.to <= at && at - one.to <= REACH).pop() : numbers.find((one) => one.from >= end && one.from - end <= REACH);
      if (near) said.add(near.n);
    }
    return { kind, said: [...said], real: counts.get(kind) };
  });
};

/** 갈래마다 하나씩 골라 합이 표의 줄 수가 되는 읽기들. */
const readsOf = (line, counts, total) =>
  ["before", "after"]
    .flatMap((side) => saidIn(line, counts, side).reduce((reads, { kind, said, real }) => reads.flatMap((read) => said.map((n) => [...read, { kind, said: n, real }])), [[]]))
    .filter((read) => read.reduce((sum, one) => sum + one.said, 0) === total);

/** @returns {{ kind: string, said: number, real: number }[]} */
export const wrongTableCounts = (text) => {
  const lines = String(text || "").split("\n").filter((line) => !isTableRow(line)).flatMap((line) => line.split(/(?<=[.!?])\s+/)).filter((one) => !supposes(one));
  return tablesIn(text).flatMap(kindsOf).flatMap(({ total, counts }) => {
    for (const line of lines) {
      const reads = readsOf(line, counts, total);
      if (!reads.length || reads.some((read) => read.every((one) => one.said === one.real))) continue;
      return reads[0].filter((one) => one.said !== one.real);
    }
    return [];
  });
};

export const wrongCountLines = (wrong) => wrong.map((one) => `- 표에서 「${one.kind}」 줄은 ${one.real}개인데 글에는 ${one.said}라고 적음`);
