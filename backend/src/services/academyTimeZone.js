/**
 * 학원의 시간대를 얻는 한 길. 셈하는 함수(utils/schoolTime.js를 쓰는 순수 함수)는 `zone`을 인자로 받고,
 * 컨트롤러·작업자 같은 바깥 층이 여기에서 한 번만 풀어 넘긴다.
 *   - 학원 문서를 이미 들고 있으면 `schoolTimeZone({ academy })`를 바로 쓴다(조회 없음).
 *   - 요청 안에서는 `requestTimeZone(req)`: 같은 요청에서 여러 번 불러도 학원을 한 번만 읽는다.
 *   - 요청 밖(알림 대기열 등)에서는 `academyTimeZone(academyId)`를 한 번 불러 값을 넘긴다.
 * 시간대를 저장하지 않은 학원은 `Asia/Seoul`이다.
 */
import { Academy } from "../models/index.js";
import { DEFAULT_TIME_ZONE, schoolTimeZone } from "../utils/schoolTime.js";

/**
 * @param {string} academyId
 * @param {{ findAcademy?: (academyId: string) => Promise<{ timezone?: unknown } | null> }} [deps] 시험용
 * @returns {Promise<string>} IANA 시간대 이름
 */
// 시험 환경(NODE_ENV=test)에서는 뿌리 DB가 없어 Academy가 빈 객체다(models/Academy.js) — 그때는 저장한 시간대가 없는 것으로 본다.
const readAcademy = (id) => (typeof Academy.findOne === "function" ? Academy.findOne({ academyId: id }).select("timezone").lean() : null);

export const academyTimeZone = async (academyId, { findAcademy = readAcademy } = {}) => {
  if (!academyId) return DEFAULT_TIME_ZONE;
  return schoolTimeZone({ academy: await findAcademy(academyId) });
};

const perRequest = new WeakMap();

/**
 * 이 요청을 보낸 사람의 학원 시간대. 요청마다 한 번만 조회한다.
 * @param {{ user?: { academyId?: string } }} req
 * @param {Parameters<typeof academyTimeZone>[1]} [deps]
 * @returns {Promise<string>}
 */
export const requestTimeZone = (req, deps) => {
  let pending = perRequest.get(req);
  if (!pending) {
    pending = academyTimeZone(req?.user?.academyId, deps);
    perRequest.set(req, pending);
  }
  return pending;
};
