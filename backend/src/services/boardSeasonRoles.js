/**
 * 학기 등록으로 사람의 역할을 정한다(보드 접근·목록·구성원이 같이 쓴다).
 */
import { Registration } from "../models/index.js";
import { canBypassSeasonRegistration, isSeasonScopedBoard } from "../utils/boardSeasonScope.js";
import { DEFAULT_TIME_ZONE, dayKey } from "../utils/schoolTime.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";

/**
 * 현재 시즌에서 사용자의 역할 조회
 * @memberof Services.BoardService
 * @function getUserRoleInSeason
 *
 * @param {string} academyId - 아카데미 ID
 * @param {string} schoolId - 학교 ID
 * @param {Object} user - 사용자 객체
 * @param {string|ObjectId} [seasonId] - 특정 시즌 ID (전달 시 해당 시즌만)
 *
 * @returns {Promise<string|null>} 역할 ("student" | "teacher" | null)
 */
export const getUserRoleInSeason = async (
  academyId,
  schoolId,
  user,
  seasonId = null
) => {
  const query = {
    user: user._id,
    schoolId,
    isActivated: true,
  };
  if (seasonId) {
    query.season = seasonId;
    const registration = await Registration(academyId).findOne(query);
    return registration?.role || null;
  }
  // 시즌을 정하지 않으면 현재 시즌의 역할을 쓴다. 아무 등록이나 고르면 지난 시즌 역할로 판정될 수 있다.
  const [registrations, timeZone] = await Promise.all([
    Registration(academyId).find(query).select("season role period").lean(),
    loadSchoolTimeZone(academyId),
  ]);
  return pickCurrentRegistration(registrations, new Date(), timeZone)?.role || null;
};

/**
 * 현재 시즌 등록을 고른다. 기간 안의 등록이 먼저이고, 없으면 시작일이 가장 늦은 등록이다.
 * 시작일이 없으면 나중에 만든 등록(_id)이 앞선다. 「오늘」은 학교 시간대의 날짜다(UTC 날짜가 아니다).
 * @param {Array<{ period?: { start?: string, end?: string }, _id?: * }>} registrations
 * @param {Date} [now]
 * @param {string} [timeZone] 학원의 시간대(services/academyTimeZone.js)
 */
export const pickCurrentRegistration = (registrations = [], now = new Date(), timeZone = DEFAULT_TIME_ZONE) => {
  if (!registrations.length) return null;
  const today = dayKey(now, timeZone);
  const inPeriod = (r) => {
    const start = r.period?.start || "";
    const end = r.period?.end || "";
    return !!start && start <= today && (!end || today <= end);
  };
  const newestFirst = [...registrations].sort((a, b) => {
    const byStart = String(b.period?.start || "").localeCompare(String(a.period?.start || ""));
    if (byStart) return byStart;
    return String(b._id || "").localeCompare(String(a._id || ""));
  });
  return newestFirst.find(inPeriod) || newestFirst[0];
};

export const seasonKey = (season) =>
  season?.toString?.() ?? (season == null ? "" : String(season));

/**
 * 등록 목록을 시즌→역할 맵으로 변환 (목록 N+1 제거용)
 * @param {Array<{ season?: *, role?: string }>} registrations
 * @returns {{ roleBySeason: Map<string, string>, registeredSeasonIds: Set<string> }}
 */
export const buildSeasonRoleIndex = (registrations = []) => {
  const roleBySeason = new Map(
    registrations.map((r) => [seasonKey(r.season), r.role])
  );
  return {
    roleBySeason,
    registeredSeasonIds: new Set(roleBySeason.keys()),
  };
};

/**
 * 사용자의 학교 시즌 등록을 한 번에 읽는다.
 * @param {string} academyId
 * @param {string} schoolId
 * @param {Object} user
 * @param {string|Promise<string>} [timeZone] 학원의 시간대. 여러 학교를 이어 볼 때는 한 번 읽은 것을 넘긴다.
 * @returns {Promise<{ roleBySeason: Map<string, string>, registeredSeasonIds: Set<string> }>}
 */
export const loadUserSeasonRoles = async (academyId, schoolId, user, timeZone = loadSchoolTimeZone(academyId)) => {
  const [registrations, zone] = await Promise.all([
    Registration(academyId).find({ user: user._id, schoolId, isActivated: true }).select("season role period").lean(),
    timeZone,
  ]);
  const index = buildSeasonRoleIndex(registrations);
  // 시즌을 정하지 않은 목록도 상세와 같은 현재 시즌 역할을 쓴다.
  index.currentRole = pickCurrentRegistration(registrations, new Date(), zone)?.role || null;
  return index;
};

/**
 * 배치된 등록으로 시즌 보드 접근 여부 (규칙 B + 운영 예외)
 * @param {Object} board
 * @param {Object} user
 * @param {Set<string>} registeredSeasonIds
 * @returns {boolean}
 */
export const canAccessSeasonBoardFromRoles = (
  board,
  user,
  registeredSeasonIds
) => {
  if (!isSeasonScopedBoard(board)) return true;
  if (canBypassSeasonRegistration(board, user)) return true;
  return registeredSeasonIds.has(seasonKey(board.season));
};

/**
 * 배치된 등록으로 보드 멤버십에 쓸 시즌 역할
 * @param {Object} board
 * @param {Map<string, string>} roleBySeason
 * @param {string|null} currentSeasonRole
 * @returns {string|null}
 */
export const resolveBoardSeasonRole = (
  board,
  roleBySeason,
  currentSeasonRole
) => {
  if (isSeasonScopedBoard(board)) {
    return roleBySeason.get(seasonKey(board.season)) || null;
  }
  return currentSeasonRole ?? null;
};
