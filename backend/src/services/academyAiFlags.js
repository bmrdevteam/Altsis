import { sentence } from "../messages/sentences.js";
/**
 * 학원의 AI 기능 스위치. 소유자는 모두 바꾸고, 아카데미 관리자는 어느 기능이든 끌 수 있지만 켜는 것은 ADMIN_ON만 된다.
 * 기능 스위치만 보낸 요청이 aiEnabled를 뒤집지 않게 한다.
 */

/** 학교 자료가 밖으로 나가지 않아 아카데미 관리자가 다시 켜도 되는 것. 쓰는 양은 Alt 한도가 막는다. */
const ADMIN_ON = new Set(["alterAgentEnabled", "imageGenEnabled", "alterEventTriggersEnabled"]);

/**
 * 나머지는 소유자만 켠다: 예약 실행(사람 없이 돈다), 웹 검색·MCP 서버·구글 연결·외부 MCP(학교 밖으로 나간다),
 * 학생 모드(미성년자 대화가 AI 제공자에게 간다), 1:1 메시지(사용자 이름으로 다른 사람에게 간다).
 */
const FLAG_KEYS = [
  ...ADMIN_ON,
  "alterSchedulesEnabled", "webSearchEnabled", "alterMcpEnabled", "alterStudentModeEnabled", "alterDmEnabled",
  "alterGoogleCalendarEnabled", "alterExternalMcpEnabled", "alterGoogleDriveEnabled",
];

const has = (body, key) => Object.prototype.hasOwnProperty.call(body, key);

const adminMay = (body) => {
  const keys = FLAG_KEYS.filter((key) => has(body, key));
  return keys.length > 0 && !("aiEnabled" in body) && keys.every((key) => body[key] === false || (body[key] === true && ADMIN_ON.has(key)));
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
