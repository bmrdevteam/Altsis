/**
 * 학교 시간대. 「어느 시간대의 몇 시인가」를 서버의 시간대(process.env.TZ)와 상관없이 셈하는 한곳이다.
 * 프런트의 frontend/src/i18n/schoolTime.ts와 같은 규칙이다.
 *
 * 값은 세 종류다.
 *   - 순간(Date·ISO 글): 그대로 저장하고, 보여 줄 때만 학교 시간대로 푼다.
 *   - 벽시계 글(「2026-12-30」, 「10:00」): 시간대가 없다. 순간으로 바꿀 때 `wallToUtc`로 학교 시간대를 입힌다.
 *   - Date에 담긴 날짜(종일 일정·반복 종료일처럼 UTC 0시 정각으로 저장한 것): `dateOnlyKey`로 읽는다.
 *
 * 시간대를 저장하지 않은 학원은 `Asia/Seoul`로 푼다(운영 서버가 지금 그렇게 돈다).
 *
 * 셈의 본체는 `alter/core/time.js`에 있다(Alter의 core는 바깥을 가져올 수 없어 거기에 한 벌만 둔다).
 * 여기는 그것을 다시 내보내고, 학원 칸(`Academy.timezone`)을 읽는 일을 맡는다.
 */
import { DEFAULT_TIME_ZONE, isTimeZone } from "../alter/core/time.js";

export {
  DEFAULT_TIME_ZONE,
  isTimeZone,
  zonedParts,
  dayKey,
  offsetMinutes,
  wallPartsToUtc,
  wallClock,
  fromWallClock,
  wallToUtc,
  addDays,
  weekdayOf,
  startOfDayUtc,
  endOfDayUtc,
  dateOnlyKey,
} from "../alter/core/time.js";

/**
 * 학원이 시간대를 명시로 저장했는지. 저장한 학원만 프런트가 학교 시각으로 고정한다.
 * @param {{ timezone?: unknown } | null | undefined} academy
 */
export const hasSchoolTimeZone = (academy) => isTimeZone(academy?.timezone);

/**
 * 화면으로 내보낼 칸. 저장한 학원만 `{ timezone }`이고 나머지는 빈 묶음이다(응답이 지금과 같다).
 * @param {{ timezone?: unknown } | null | undefined} academy
 * @returns {{ timezone?: string }}
 */
export const timeZoneField = (academy) => (hasSchoolTimeZone(academy) ? { timezone: academy.timezone } : {});

/**
 * 이 학교의 시간대. 지금은 학원의 값 하나다 — 학교별 값을 둘 때는 여기에서 먼저 본다.
 * @param {{ academy?: { timezone?: unknown } | null, school?: object | null }} [input]
 * @returns {string}
 */
export const schoolTimeZone = ({ academy } = {}) =>
  hasSchoolTimeZone(academy) ? academy.timezone : DEFAULT_TIME_ZONE;

/**
 * 저장 요청에 온 시간대 값을 읽는다. 칸이 없으면 그대로 두고, 빈 값이면 지우고(= 지정 안 함), IANA 이름이면 저장한다.
 * @param {unknown} raw
 * @returns {{ kind: "keep" } | { kind: "clear" } | { kind: "set", timezone: string } | { kind: "invalid" }}
 */
export const timeZoneChange = (raw) => {
  if (raw === undefined) return { kind: "keep" };
  if (raw === null || raw === "") return { kind: "clear" };
  return isTimeZone(raw) ? { kind: "set", timezone: raw } : { kind: "invalid" };
};
