/**
 * 파일·폴더 이름에 넣는 시각 글. 서버 시간대가 아니라 학교 시간대의 벽시계로 쓴다(서울 학원은 예전과 같은 글이다).
 */
import { DEFAULT_TIME_ZONE, zonedParts } from "./schoolTime.js";

const pad = (value, width = 2) => String(value).padStart(width, "0");

/**
 * 「YYYYMMDDHHmmss」 — 양식 첨부 경로.
 * @param {Date|number} [now]
 * @param {string} [zone] 학교 시간대
 */
export const compactStamp = (now = new Date(), zone = DEFAULT_TIME_ZONE) => {
  const p = zonedParts(now, zone);
  return `${p.year}${pad(p.month)}${pad(p.day)}${pad(p.hour)}${pad(p.minute)}${pad(p.second)}`;
};

/**
 * 「YYYY-MM-DD_HH:mm:ss.SSS」 — 학원 백업 폴더 이름.
 * @param {Date|number} [now]
 * @param {string} [zone] 학교 시간대
 */
export const backupStamp = (now = new Date(), zone = DEFAULT_TIME_ZONE) => {
  const p = zonedParts(now, zone);
  const ms = ((new Date(now).getTime() % 1000) + 1000) % 1000;
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}_${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}.${pad(ms, 3)}`;
};
