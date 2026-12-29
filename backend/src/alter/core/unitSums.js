/**
 * 배치표 한 줄에 말로 풀어 적은 수(「1반 27명, 3반 9명」)와 그 줄의 합계를 견준다. No domain imports.
 * 45인승 배치표가 세 줄 모두 38명이라 했지만 더하면 29명·47명이라 한 차는 정원을 넘었다(2026-12-28 teacher 23차 tx-bus-seats).
 * 칸마다 수 하나인 표는 core/tableSums.js가 본다. 더하는 표인지는 맞게 더한 줄이 하나라도 있는 것으로 안다.
 */
import { tablesIn } from "./tableSums.js";

const SUM = "합";
const TOTAL = /^(\d[\d,]*)\s*(\D{1,2})$/;
const number = (text) => Number(text.replace(/,/g, ""));

const addsUp = (row, at) => {
  const said = TOTAL.exec(row[at] || "");
  if (!said) return null;
  const parts = row.flatMap((cell, i) => (i === at ? [] : [...cell.matchAll(/(\d[\d,]*)\s*(\D)/g), ...cell.matchAll(/(\d[\d,]*)()$/g)].filter((m) => m[2] && said[2].startsWith(m[2])).map((m) => number(m[1]))));
  return parts.length < 2 ? null : { label: row[0], parts, said: number(said[1]), sum: parts.reduce((a, b) => a + b, 0), unit: said[2] };
};

/** @returns {{ label: string, parts: number[], said: number, sum: number, unit: string }[]} */
export const wrongUnitSums = (text) =>
  tablesIn(text).flatMap(({ head, rows }) => {
    const at = head.findIndex((cell) => cell.includes(SUM));
    if (at < 1) return [];
    const checked = rows.map((row) => addsUp(row, at)).filter(Boolean);
    const wrong = checked.filter((one) => one.sum !== one.said);
    return wrong.length < checked.length ? wrong : [];
  });

export const unitSumsNote = (wrong) =>
  `답의 표에서 합계가 틀렸습니다: ${wrong.map((one) => `「${one.label}」 ${one.parts.join("+")}=${one.sum}${one.unit}, 적은 값 ${one.said}${one.unit}`).join("; ")}. 합계 글자만 고치지 말고 배치를 다시 짜세요: 줄마다 더한 값이 정원을 넘지 않고, 갈래마다 나눈 수의 합이 사용자가 준 수와 같아야 합니다. 셈하는 도구가 있으면 그것으로 확인한 뒤, 표와 표를 설명하는 문장을 같은 수로 처음부터 다시 쓰세요.`;
