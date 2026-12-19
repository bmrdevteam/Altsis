/**
 * Owner-only academy AI toggles. A flag-only body must not flip aiEnabled.
 */

const FLAG_KEYS = [
  "alterSchedulesEnabled",
  "alterEventTriggersEnabled", "webSearchEnabled", "imageGenEnabled", "alterMcpEnabled", "alterInboxEnabled",
  "alterStudentModeEnabled", "alterDmEnabled", "alterGoogleCalendarEnabled", "alterExternalMcpEnabled",
  "alterGoogleDriveEnabled"];

const mentionsFlag = (body) => FLAG_KEYS.some((key) => Object.prototype.hasOwnProperty.call(body, key));

export const applyAcademyAiFlags = (academy, body = {}, { owner = false } = {}) => {
  const eventFlag = body.alterEventTriggersEnabled;
  const webFlag = body.webSearchEnabled;
  const imageFlag = body.imageGenEnabled;
  const scheduleFlag = body.alterSchedulesEnabled;
  const mcpFlag = body.alterMcpEnabled;
  const inboxFlag = body.alterInboxEnabled;
  const studentFlag = body.alterStudentModeEnabled;
  const dmFlag = body.alterDmEnabled;
  const googleFlag = body.alterGoogleCalendarEnabled;
  const externalMcpFlag = body.alterExternalMcpEnabled;
  const driveFlag = body.alterGoogleDriveEnabled;
  if (!owner) {
    if (
      typeof eventFlag !== "boolean" ||
      "aiEnabled" in body ||
      "webSearchEnabled" in body ||
      "imageGenEnabled" in body ||
      "alterSchedulesEnabled" in body ||
      "alterMcpEnabled" in body ||
      "alterInboxEnabled" in body ||
      "alterStudentModeEnabled" in body ||
      "alterDmEnabled" in body ||
      "alterGoogleCalendarEnabled" in body ||
      "alterExternalMcpEnabled" in body ||
      "alterGoogleDriveEnabled" in body
    ) {
      return { status: 403, message: "권한이 없습니다." };
    }
    academy.alterEventTriggersEnabled = eventFlag;
    return { ok: true, eventOnly: true };
  }
  if (typeof eventFlag === "boolean") academy.alterEventTriggersEnabled = eventFlag;
  if (typeof scheduleFlag === "boolean") academy.alterSchedulesEnabled = scheduleFlag;
  if (typeof webFlag === "boolean") academy.webSearchEnabled = webFlag;
  if (typeof imageFlag === "boolean") academy.imageGenEnabled = imageFlag;
  // 외부 AI 클라이언트용 MCP 서버. 학교 데이터가 밖으로 나가므로 소유자만 켠다.
  if (typeof mcpFlag === "boolean") academy.alterMcpEnabled = mcpFlag;
  // Alter 요청함. 요청 글이 교사의 개인 AI(학원이 고른 공급자 밖)로 나가므로 소유자만 켠다.
  if (typeof inboxFlag === "boolean") academy.alterInboxEnabled = inboxFlag;
  // 학생 계정의 Alter. 미성년자 대화가 AI 제공자에게 가므로 소유자만 켠다.
  if (typeof studentFlag === "boolean") academy.alterStudentModeEnabled = studentFlag;
  // Alter의 1:1 메시지 보내기. 사용자 이름으로 다른 사람에게 가므로 소유자만 켠다.
  if (typeof dmFlag === "boolean") academy.alterDmEnabled = dmFlag;
  // 사용자 본인의 구글 캘린더 연결. 학교 밖 서비스에 토큰을 맡기므로 소유자만 켠다.
  if (typeof googleFlag === "boolean") academy.alterGoogleCalendarEnabled = googleFlag;
  // 소유자가 허용한 외부 MCP 서버. 요청이 학교 밖으로 나가므로 소유자만 켠다.
  if (typeof externalMcpFlag === "boolean") academy.alterExternalMcpEnabled = externalMcpFlag;
  // 사용자 본인 구글 드라이브에서 고른 파일 읽기. 학교 밖 서비스에 토큰을 맡기므로 소유자만 켠다.
  if (typeof driveFlag === "boolean") academy.alterGoogleDriveEnabled = driveFlag;
  const flagOnly = !("aiEnabled" in body) && mentionsFlag(body);
  if (typeof body.aiEnabled === "boolean") academy.aiEnabled = body.aiEnabled;
  else if (!flagOnly) academy.aiEnabled = !academy.aiEnabled;
  return { ok: true, eventOnly: false };
};
