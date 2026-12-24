/**
 * 사용자 본인의 구글 캘린더 연결과 호출. 연결(OAuth)은 services/alterGoogleOAuth.js가 한다.
 *
 * - 범위: 일정 읽기·추가(calendar.events)와 계정 주소 표시(openid email)만.
 * - 학원 스위치(alterGoogleCalendarEnabled)가 꺼져 있으면 연결도 호출도 하지 않는다.
 */
import { DEFAULT_TIME_ZONE } from "../utils/schoolTime.js";
import {
  GOOGLE_BROWSER_COOKIE,
  activeGoogleConnection,
  disconnectGoogle,
  finishGoogleConnect,
  getGoogleStatus,
  googleAccessToken,
  googleFail,
  googleFetch,
  googleOAuthConfig,
  startGoogleConnect,
  touchGoogleConnection,
} from "./alterGoogleOAuth.js";

export { GOOGLE_BROWSER_COOKIE, googleOAuthConfig };

export const GOOGLE_CALENDAR_PROVIDER = "google_calendar";
export const GOOGLE_CALENDAR_SCOPES = Object.freeze([
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
]);

const EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const provider = GOOGLE_CALENDAR_PROVIDER;

/** 화면용 상태. */
export const getGoogleCalendarStatus = async ({ academyId, user }, deps = {}) => {
  const { doc, ...status } = await getGoogleStatus({ academyId, user, provider }, deps);
  return status;
};

export const startGoogleCalendarConnect = (args, deps = {}) => startGoogleConnect({ ...args, provider }, deps);

/** 콜백은 서비스와 상관없이 하나다. state로 찾은 연결이 어느 서비스인지 안다. */
export const finishGoogleCalendarConnect = finishGoogleConnect;

export const disconnectGoogleCalendar = (args, deps = {}) => disconnectGoogle({ ...args, provider }, deps);

const callCalendar = async (deps, url, init, token) => {
  const res = await googleFetch(deps, url, init, token);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    throw googleFail("GOOGLE_FORBIDDEN", 403, "구글 캘린더가 요청을 거절했습니다. 설정의 「Alter › 구글 연결」에서 다시 연결해 주세요.");
  }
  if (!res.ok) throw googleFail("GOOGLE_UNAVAILABLE", 502, "구글 캘린더에 지금 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  return data;
};

/**
 * 기본 캘린더의 일정(반복 일정은 펼친 하나하나). 글은 사용자가 아닌 사람이 쓴 것일 수 있다.
 * @returns {Promise<{ events: object[], more: boolean }>}
 */
export const listGoogleCalendarEvents = async ({ academyId, user, timeMin, timeMax, limit = 50, now = new Date(), timeZone = DEFAULT_TIME_ZONE }, deps = {}) => {
  const { token, id } = await googleAccessToken({ academyId, user, provider, now }, deps);
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: String(limit + 1),
    timeZone, // 구글이 돌려주는 시각의 표기 시간대(순간은 같다). 학교 시간대로 받는다.
  });
  const data = await callCalendar(deps, `${EVENTS_URL}?${params.toString()}`, { method: "GET" }, token);
  await touchGoogleConnection(academyId, id, now);
  const items = Array.isArray(data.items) ? data.items : [];
  return { events: items.slice(0, limit), more: items.length > limit };
};

/** 기본 캘린더에 일정 하나를 넣는다. 확인 카드를 누른 뒤에만 부른다. */
export const insertGoogleCalendarEvent = async ({ academyId, user, event, expectedSub, now = new Date() }, deps = {}) => {
  const { token, id } = await googleAccessToken({ academyId, user, provider, expectedSub, now }, deps);
  const data = await callCalendar(
    deps,
    EVENTS_URL,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event) },
    token
  );
  await touchGoogleConnection(academyId, id, now);
  return { id: String(data.id || ""), htmlLink: String(data.htmlLink || "") };
};

/** 지금 연결된 계정(확인 카드에 적고, 누를 때 같은 계정인지 본다). 없으면 null. */
export const activeGoogleAccount = ({ academyId, user }) => activeGoogleConnection({ academyId, user, provider });
