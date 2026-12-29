/**
 * 채점 기준표의 단계 점수가 이어지는지 코드로 본다. No domain imports.
 * 「상 15 / 중 9~10 / 하 4~5 / 0」이면 11~14점 답안을 줄 자리가 없다(2026-12-28 #2847 37·38묶음, 평가 두 번 연속 교사가 짚어 고침).
 */
import { tablesIn } from "./tableSums.js";

const POINT = "점";
/** 적은 점수 말고는 주지 않는다고 밝힌 표(「표에 적힌 점수만 줍니다」)는 비어 보여도 맞는 표다. */
const ONLY_THESE = "점수만";
const MIN_LEVELS = 3;
const BAND = /^(\d{1,3}(?:\.\d{1,2})?)(?:\s*(\p{L})?\s*[~∼–-]\s*(\d{1,3}(?:\.\d{1,2})?))?\s*(\p{L})(?!\p{L})/u;

/** 칸 첫머리의 점수 구간. 없으면 null. */
const bandOf = (cell) => {
  const m = BAND.exec(String(cell || "").trim());
  if (!m || m[4] !== POINT || (m[2] && m[2] !== POINT)) return null;
  const ends = [Number(m[1]), Number(m[3] ?? m[1])];
  return { low: Math.min(...ends), high: Math.max(...ends) };
};
const show = ({ low, high }) => (low === high ? `${low}` : `${low}~${high}`);

/** 점수를 매기는 단위. 0.25점까지 나누는 기준표는 1점과 0점 사이도 비면 안 된다(#3223 60묶음: 「5.00~8.75 / 1.00~4.75 / 0」). */
const STEPS = [1, 0.5, 0.25, 0.1];
const stepOf = (bands) => STEPS.find((step) => bands.every(({ low, high }) => [low, high].every((n) => Number.isInteger(round(n / step))))) || 0.05;
const round = (n) => Math.round(n * 1000) / 1000;

/** 높은 단계부터 적은 구간들에서 어느 단계에도 없는 점수와 두 단계에 든 점수. */
const faults = (bands, step = stepOf(bands)) =>
  bands.slice(1).flatMap((band, i) => {
    const above = bands[i];
    if (round(above.low - band.high) > step) return [`${show({ low: round(band.high + step), high: round(above.low - step) })}점이 어느 단계에도 없음`];
    return above.low <= band.high ? [`${show({ low: above.low, high: band.high })}점이 두 단계에 있음`] : [];
  });

/** 이어 적은 구간들을 높은 쪽부터 낮아지는 묶음으로 나눈다. */
const runs = (bands) => {
  const out = [];
  for (const band of bands) {
    const last = out[out.length - 1];
    if (band && last?.length && band.high < last[last.length - 1].high) last.push(band);
    else out.push(band ? [band] : []);
  }
  return out.filter((run) => run.length >= MIN_LEVELS);
};

/** @returns {string[]} 「설계(15점): 12~14점이 어느 단계에도 없음」 */
export const scoreGaps = (text) => {
  if (String(text || "").includes(ONLY_THESE)) return [];
  // 단계를 가로로 적은 줄만 본다. 세로로 낮아지는 점수는 문항 배점이나 부분 점수일 때가 많았다(저장된 답으로 확인).
  return tablesIn(text).flatMap(({ rows }) => rows.flatMap((row) => runs(row.slice(1).map(bandOf)).flatMap((run) => faults(run).map((one) => `「${row[0].slice(0, 20)}」 ${one}`))));
};
