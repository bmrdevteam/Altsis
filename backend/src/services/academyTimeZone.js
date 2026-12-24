/**
 * 학원의 시간대를 읽는 한곳. 「오늘」처럼 학교의 날짜로 견줘야 하는 서버 코드가 쓴다.
 * 시간대를 저장하지 않은 학원은 서울이다(utils/schoolTime.js).
 * 읽다가 실패해도 접근 판정·응답 저장을 막지 않도록 서울로 돌아간다(지금 운영과 같은 값) — 까닭은 로그에 남긴다.
 */
import { Academy } from "../models/index.js";
import { logger } from "../log/logger.js";
import { DEFAULT_TIME_ZONE, schoolTimeZone } from "../utils/schoolTime.js";

const findAcademy = (academyId) => Academy.findOne({ academyId }).select("timezone").lean();

/**
 * @param {string} academyId
 * @param {{ findAcademy?: (academyId: string) => Promise<{ timezone?: string }|null> }} [deps] 시험용
 * @returns {Promise<string>} IANA 시간대 이름
 */
export const loadSchoolTimeZone = async (academyId, deps = {}) => {
  if (!academyId) return DEFAULT_TIME_ZONE;
  try {
    return schoolTimeZone({ academy: await (deps.findAcademy || findAcademy)(academyId) });
  } catch (err) {
    logger.warn(`academy time zone lookup failed (${academyId}): ${err.message}`);
    return DEFAULT_TIME_ZONE;
  }
};

const perRequest = new WeakMap();
const perContext = new WeakMap();

/**
 * 요청(req)이 없는 문맥(Alter 턴의 ctx)의 학원 시간대. 문맥이 이미 싣고 있으면(`ctx.timeZone`) 그것을 쓰고,
 * 아니면 `ctx.academyId`로 한 번 읽어 그 문맥에 묶어 둔다(같은 턴의 화면 판정과 같은 시간대).
 * @param {{ academyId?: string, timeZone?: string }} ctx
 * @param {Parameters<typeof loadSchoolTimeZone>[1]} [deps] 시험용
 * @returns {Promise<string>}
 */
export const contextTimeZone = (ctx, deps) => {
  if (ctx?.timeZone) return Promise.resolve(ctx.timeZone);
  if (!ctx || typeof ctx !== "object") return loadSchoolTimeZone(undefined, deps);
  let pending = perContext.get(ctx);
  if (!pending) {
    pending = loadSchoolTimeZone(ctx.academyId, deps);
    perContext.set(ctx, pending);
  }
  return pending;
};

/**
 * 이 요청을 보낸 사람의 학원 시간대. 같은 요청에서 여러 번 불러도 학원을 한 번만 읽는다.
 * 셈하는 순수 함수는 `zone`을 인자로 받고, 컨트롤러가 여기에서 한 번 풀어 넘긴다.
 * @param {{ user?: { academyId?: string } }} req
 * @param {Parameters<typeof loadSchoolTimeZone>[1]} [deps] 시험용
 * @returns {Promise<string>}
 */
export const requestTimeZone = (req, deps) => {
  let pending = perRequest.get(req);
  if (!pending) {
    pending = loadSchoolTimeZone(req?.user?.academyId, deps);
    perRequest.set(req, pending);
  }
  return pending;
};
