/**
 * 「4월 19일(월)까지 받습니다. 4월 19일(월) 이후에는 받지 않습니다」는 19일이 두 쪽에 다 들어 어긋난다(2026-12-29 ch-22d, 세 판 모두).
 * 같은 날을 「까지」로 받은 글이고 그 뒤가 안 한다는 말이면 「…이 지나면」으로 바꾼다. 문서에 까지가 있고 답에만 이후가 있으면 문서를 함께 준다. No domain imports.
 */
import { WITH_DAY } from "./koDates.js";

const AFTER = " 이후에는";
const PASSED = "이 지나면";
const UNTIL = "까지";
const NOT = "않";
const DAY_END = /\d{1,2}\p{L}\s?\d{1,2}\p{L}(?:\(\p{L}\))?$/u;

const DAY_TOPIC = "은";
const WEEKDAY = "요일";
const NOT_THIS = "아니라";
/**
 * 「2027년 4월 7일(수)은 수요일입니다」처럼 요일을 짚어 주는 문장에서 괄호의 요일을 뺀다. 빠진 요일을 코드가 붙여 하나 마나 한 말이 되었다
 * (2026-12-29 ch-01c·03c·05c·09c, 다섯 판 거의 모두). 「은」 바로 뒤나 「목요일이 아니라」 뒤에 같은 요일이 오는 때만이다.
 */
export const plainWeekday = (text) =>
  WITH_DAY.reduce((out, { re }) => out.replace(re, (...m) => {
    const rest = m[m.length - 1].slice(m[m.length - 2] + m[0].length).split(/[\n.]/)[0];
    if (!rest.startsWith(DAY_TOPIC)) return m[0];
    const between = rest.slice(DAY_TOPIC.length).split(`${m[6]}${WEEKDAY}`);
    const lead = between[0].replace(/[\s*]/g, "");
    return between.length > 1 && (!lead || lead.endsWith(NOT_THIS)) ? m[1] : m[0];
  }), String(text || ""));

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
