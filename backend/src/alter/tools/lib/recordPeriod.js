/**
 * 기록 줄의 날짜와 기간(#1735).
 *
 * 기록 양식 칸에는 날짜 형식이 따로 없어 교사가 「2026-12-03」「2026.12.3」「12월 3일」처럼 글로 적는다.
 * 「12월 상담 기록이 없는 학생」을 물으면 모델이 학생마다 기록을 하나씩 읽다 단계 한도에 걸렸다.
 * 기간 안 기록은 코드가 센다: 줄의 칸 값 중 날짜로만 된 값을 읽어 기간과 견준다. 날짜를 못 읽은 줄은 따로 세어 밝힌다.
 */

import { MENTION_RES } from "../../core/koDates.js";
import { quoteWith } from "../../core/particle.js";

const pad = (n) => String(n).padStart(2, "0");
const day = (y, m, d) => {
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d)) return "";
  return `${y}-${pad(m)}-${pad(d)}`;
};
const lastDay = (y, m) => new Date(Date.UTC(Number(y), Number(m), 0)).getUTCDate();

/**
 * 기간 말 → { from, to } (YYYY-MM-DD). 「2026-12」은 그 달 전체, 날짜 하나는 그날, 둘은 처음~끝.
 * @returns {{ from: string, to: string } | { error: string } | null}
 */
export const parsePeriod = (text) => {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const tokens = [...raw.matchAll(/(\d{4})[-./](\d{1,2})(?:[-./](\d{1,2}))?/g)];
  const bad = { error: `기간 ${quoteWith(raw, "을/를")} 읽지 못했습니다. period는 2026-12(한 달)나 2026-12-01~2026-12-31처럼 넣어 다시 부르세요.` };
  if (!tokens.length || tokens.length > 2) return bad;
  const ends = tokens.map(([, y, m, d], index) => {
    if (d) return day(y, m, d);
    if (!day(y, m, 1)) return "";
    return index === 0 ? day(y, m, 1) : day(y, m, lastDay(y, m));
  });
  if (ends.some((one) => !one)) return bad;
  const from = ends[0];
  const to = tokens.length === 2 ? ends[1] : tokens[0][3] ? ends[0] : day(tokens[0][1], tokens[0][2], lastDay(tokens[0][1], tokens[0][2]));
  return from <= to ? { from, to } : { from: to, to: from };
};

/**
 * 「2026년 12월 3일」「12월 3일(수)」「2026-12-03 14:00」: 값 맨 앞이 날짜이고 뒤에 요일·시각 정도만 붙은 것.
 * 날짜 꼴은 core/koDates가 요청 속 날짜를 읽는 꼴(MENTION_RES)을 같이 쓴다. 문장 속 날짜는 읽지 않는다
 * (기록 내용에 적힌 다른 날을 기록한 날로 보지 않게).
 */
const cellDate = (text, year) => {
  for (const { re, parts } of MENTION_RES.slice(0, 2)) {
    for (const m of text.matchAll(re)) {
      if (m.index !== 0 || text.slice(m[0].length).trim().length > 6) continue;
      const p = parts(m);
      const y = p.year || Number(year) || 0;
      const found = y ? day(y, p.month, p.day) : "";
      if (found) return found;
    }
  }
  return "";
};

// 2026.12.3 · 2026/12/03 · 2026. 12. 3.(수): 점·빗금 꼴(「-」와 「년 월 일」 꼴은 core/koDates cellDate가 읽는다).
const DOTTED = /^(\d{4})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{1,2})\.?/;

/** 칸 값 하나가 날짜로만 되어 있으면 YYYY-MM-DD, 아니면 "". 연도가 없으면 기간의 연도를 쓴다. */
export const valueDate = (value, year) => {
  const text = String(value ?? "").trim();
  if (!text || text.length > 30) return "";
  const found = cellDate(text, year);
  if (found) return found;
  const dotted = text.match(DOTTED);
  return dotted && text.slice(dotted[0].length).trim().length <= 6 ? day(dotted[1], dotted[2], dotted[3]) : "";
};

/** 기록 줄 하나의 날짜들(칸 순서대로). */
export const rowDates = (row, year) =>
  row && typeof row === "object" ? Object.values(row).map((value) => valueDate(value, year)).filter(Boolean) : [];

/**
 * 기간 안에 든 줄 수와 날짜를 못 읽은 줄 수. 줄의 날짜 중 하나라도 기간 안이면 그 줄을 센다.
 * @param {object[]} rows 값이 든 줄
 * @param {{ from: string, to: string }} period
 */
export const countInPeriod = (rows, period) => {
  const year = period.from.slice(0, 4);
  let inside = 0;
  let undated = 0;
  for (const row of rows) {
    const dates = rowDates(row, year);
    if (!dates.length) undated += 1;
    else if (dates.some((date) => date >= period.from && date <= period.to)) inside += 1;
  }
  return { inside, undated };
};

/** 기간을 사람 말로. */
export const periodText = (period) => (period.from === period.to ? period.from : `${period.from}~${period.to}`);
