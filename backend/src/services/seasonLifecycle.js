/**
 * 학기 활성화·기간 바꾸기. 학기 설정 화면(컨트롤러)과 Alter 설정 카탈로그가 함께 쓴다.
 * 학기와 그 학기의 등록(registration)을 같은 값으로 맞춘다.
 */

import { Registration } from "../models/index.js";
import { sentenceError } from "../messages/sentences.js";
import { keepSchoolAiOn } from "./schoolAi.js";

/**
 * 학기를 켜거나 끈다. 처음 켤 때는 학기의 평가 양식을 등록에도 복사한다(화면과 같다).
 * @param {string} academyId
 * @param {object} season Mongoose 문서
 * @param {boolean} on
 */
export const setSeasonActivated = async (academyId, season, on) => {
  if (on && season.isActivated) return season;
  await keepSchoolAiOn(academyId, season.school);
  if (on) {
    season.isActivated = true;
    const first = !season.isActivatedFirst;
    if (first) season.isActivatedFirst = true;
    await season.save();
    await Registration(academyId).updateMany(
      { season: season._id },
      first ? { isActivated: true, formEvaluation: season.formEvaluation } : { isActivated: true }
    );
    return season;
  }
  season.isActivated = false;
  await season.save();
  await Registration(academyId).updateMany({ season: season._id }, { isActivated: false });
  return season;
};

/**
 * 학기 기간을 바꾸고 등록에도 같은 기간을 쓴다. start·end는 "YYYY-MM-DD".
 * @param {string} academyId
 * @param {object} season Mongoose 문서
 * @param {{ start?: string, end?: string }} period
 */
export const setSeasonPeriod = async (academyId, season, period) => {
  if (periodBackwards(period)) throw sentenceError("periodBackwards", null, { status: 400 });
  season.period = { start: period.start, end: period.end };
  season.markModified("period");
  await season.save();
  await Registration(academyId).updateMany({ season: season._id }, { period: season.period });
  return season;
};

/** 끝이 시작보다 앞서는 기간인가(#2567). 한쪽이 비면 묻지 않는다. "YYYY-MM-DD"는 글자 비교가 날짜 비교다. */
export const periodBackwards = (period) => !!(period?.start && period?.end && String(period.end) < String(period.start));
