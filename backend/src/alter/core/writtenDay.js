/**
 * 새로 쓰는 문서의 「작성일」은 쓰는 날(오늘)이다. No domain imports outside core.
 * 경위서에 사고가 난 날을 작성일로 적었는데, 같은 글에 다음 날 받은 전화가 있었다(2026-12-27 teacher22 tw-accident).
 * 사용자가 작성일을 말했거나 앞 문서에 있던 줄이면 그대로 둔다.
 */
import { issueDateLabel, koWeekday, kstToday } from "./koDates.js";

const WRITTEN = "작성일";
const TO_FILL = "(추후 기입)";
const FULL_DATE = /^([*\s:|]*)(\d{4}\D{1,3}\d{1,2}\D{1,3}\d{1,2}(?:\p{L}|\.)?\s*(?:\([^)]{1,4}\))?)/u;

const todayLike = (hit, now, zone) => {
  if (!hit.includes(".")) return issueDateLabel(now, zone);
  const t = kstToday(now, zone);
  const day = new Date(t);
  return `${day.getUTCFullYear()}. ${day.getUTCMonth() + 1}. ${day.getUTCDate()}.(${koWeekday(t)})`;
};

/** 오늘이 아닌 작성일을 오늘로 바꾼다. 글이 앞날의 일을 이미 있었던 일로 적었으면(작성일이 오늘보다 뒤) 날을 정할 수 없으니 비운다. */
export const withWrittenDay = (content, { said = "", prior = "", now = new Date(), zone = undefined } = {}) => {
  if (!String(content).includes(WRITTEN) || String(said).includes(WRITTEN)) return content;
  const today = kstToday(now, zone);
  return String(content)
    .split("\n")
    .map((line) => {
      const at = line.indexOf(WRITTEN);
      if (at < 0 || String(prior).includes(line)) return line;
      const start = at + WRITTEN.length;
      const hit = line.slice(start).match(FULL_DATE);
      if (!hit) return line;
      const [year, month, day] = hit[2].match(/\d+/g).map(Number);
      const t = Date.UTC(year, month - 1, day);
      if (t === today) return line;
      const rest = line.slice(start + hit[0].length);
      if (t > today && rest.replace(/[*|\s]/g, "")) return line; // 「1월 6일 이후 (추후 기입)」처럼 이미 설명이 붙었다
      return `${line.slice(0, start)}${hit[1]}${t < today ? todayLike(hit[2], now, zone) : TO_FILL}${rest}`;
    })
    .join("\n");
};
