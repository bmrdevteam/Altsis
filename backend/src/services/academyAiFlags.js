import { sentence } from "../messages/sentences.js";
/**
 * 학원의 AI 기능 스위치. 소유자와 아카데미 관리자가 모두 켜고 끈다. AI 전체(aiEnabled)와 OWNER_ONLY는 소유자만 바꾼다.
 * 기능 스위치만 보낸 요청이 aiEnabled를 뒤집지 않게 한다.
 */

/** 소유자가 서버 주소와 토큰을 등록하는 화면에 함께 있는 스위치. 관리자 화면에는 없다. */
const OWNER_ONLY = new Set(["alterExternalMcpEnabled"]);
const FLAG_KEYS = [
  "alterAgentEnabled", "imageGenEnabled", "alterEventTriggersEnabled",
  "alterSchedulesEnabled", "webSearchEnabled", "alterMcpEnabled", "alterStudentModeEnabled", "alterDmEnabled", "alterDmReadEnabled",
  "alterGoogleCalendarEnabled", "alterGoogleDriveEnabled", ...OWNER_ONLY,
];

const has = (body, key) => Object.prototype.hasOwnProperty.call(body, key);

const adminMay = (body) => {
  const keys = FLAG_KEYS.filter((key) => has(body, key));
  return keys.length > 0 && !("aiEnabled" in body) && keys.every((key) => typeof body[key] === "boolean" && !OWNER_ONLY.has(key));
};

/** @returns {{ status: number } | { ok: true, flagsOnly: boolean }} flagsOnly: 기능 스위치만 바꿔 플랜은 그대로다 */
export const applyAcademyAiFlags = (academy, body = {}, { owner = false } = {}) => {
  if (!owner && !adminMay(body)) return { status: 403, ...sentence("noPermission") };
  FLAG_KEYS.forEach((key) => {
    if (typeof body[key] === "boolean") academy[key] = body[key];
  });
  if (!owner) return { ok: true, flagsOnly: true };
  const flagOnly = !("aiEnabled" in body) && FLAG_KEYS.some((key) => has(body, key));
  if (typeof body.aiEnabled === "boolean") academy.aiEnabled = body.aiEnabled;
  else if (!flagOnly) academy.aiEnabled = !academy.aiEnabled;
  return { ok: true, flagsOnly: false };
};
