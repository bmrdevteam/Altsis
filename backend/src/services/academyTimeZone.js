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
