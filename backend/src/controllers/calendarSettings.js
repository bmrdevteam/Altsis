/**
 * CalendarSettings Controller namespace
 * @namespace APIs.CalendarSettingsAPI
 */

import { logger } from "../log/logger.js";
import { getOrCreateCalendarSetting } from "../services/calendarSettings.js";
import { fail } from "../messages/sentences.js";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const VALID_CATEGORY_KEYS = [
  "schoolCalendar",
  "personalCalendar",
  "enrollments",
  "mentorings",
  "memos",
];

/** 일정 화면에서 숨긴 캘린더 키(기본 캘린더 종류 또는 custom_<사용자 캘린더 id>). */
const HIDDEN_KEY_REGEX = /^(schoolCalendar|personalCalendar|enrollments|mentorings|memos|custom_[a-f0-9]{24})$/;
const HIDDEN_MAX = 200;

/**
 * @memberof APIs.CalendarSettingsAPI
 * @function RCalendarSettings API
 * @description 캘린더 설정 조회 API
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"GET"} req.method
 * @param {"/calendar-settings/settings"} req.url
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Number[]} res.visibleDays - 표시할 요일
 * @param {string|null} res.referenceTime - 기준 시간
 * @param {Object} res.categoryColors - 카테고리별 색상
 */
export const getSettings = async (req, res) => {
  try {
    const setting = await getOrCreateCalendarSetting(
      req.user.academyId,
      req.user
    );

    return res.status(200).send({
      visibleDays: setting.visibleDays,
      referenceTime: setting.referenceTime,
      categoryColors: setting.categoryColors,
      // 한 번도 저장하지 않았으면 null(화면은 이 브라우저에 남은 값을 쓰고 서버에 올린다).
      hiddenCalendars: Array.isArray(setting.hiddenCalendars) ? setting.hiddenCalendars : null,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.CalendarSettingsAPI
 * @function UCalendarSettings API
 * @description 캘린더 설정 수정 API
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"PUT"} req.method
 * @param {"/calendar-settings/settings"} req.url
 *
 * @param {Object} req.body
 * @param {Number[]?} req.body.visibleDays - 표시할 요일
 * @param {string?} req.body.referenceTime - 기준 시간 (HH:MM 또는 null)
 * @param {Object?} req.body.categoryColors - 카테고리별 색상
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Number[]} res.visibleDays
 * @param {string|null} res.referenceTime
 * @param {Object} res.categoryColors
 */
export const updateSettings = async (req, res) => {
  try {
    const setting = await getOrCreateCalendarSetting(
      req.user.academyId,
      req.user
    );

    // Update visibleDays
    if (req.body.visibleDays !== undefined) {
      if (!Array.isArray(req.body.visibleDays)) {
        return fail(res, 400, "visibleDaysMustBeArray");
      }
      if (req.body.visibleDays.length === 0) {
        return fail(res, 400, "weekdayRequired");
      }
      const validDays = req.body.visibleDays.every(
        (d) => Number.isInteger(d) && d >= 0 && d <= 6
      );
      if (!validDays) {
        return fail(res, 400, "invalidWeekday");
      }
      setting.visibleDays = req.body.visibleDays;
    }

    // Update referenceTime
    if (req.body.referenceTime !== undefined) {
      if (req.body.referenceTime === null) {
        setting.referenceTime = null;
      } else if (TIME_REGEX.test(req.body.referenceTime)) {
        setting.referenceTime = req.body.referenceTime;
      } else {
        return fail(res, 400, "invalidTimeFormat");
      }
    }

    // Update categoryColors
    if (req.body.categoryColors) {
      for (const key of VALID_CATEGORY_KEYS) {
        if (key in req.body.categoryColors) {
          if (
            req.body.categoryColors[key] === null ||
            req.body.categoryColors[key] === ""
          ) {
            setting.categoryColors[key] = undefined;
          } else if (!HEX_COLOR_REGEX.test(req.body.categoryColors[key])) {
            return fail(res, 400, "invalidColorValue", { key });
          } else {
            setting.categoryColors[key] = req.body.categoryColors[key];
          }
        }
      }
      setting.markModified("categoryColors");
    }

    // Update hiddenCalendars (일정 화면에서 숨길 캘린더 종류)
    if (req.body.hiddenCalendars !== undefined) {
      const hidden = req.body.hiddenCalendars;
      if (
        !Array.isArray(hidden) ||
        hidden.length > HIDDEN_MAX ||
        !hidden.every((k) => typeof k === "string" && HIDDEN_KEY_REGEX.test(k))
      ) {
        return fail(res, 400, "invalidHiddenCalendars");
      }
      setting.hiddenCalendars = [...new Set(hidden)];
    }

    await setting.save();

    return res.status(200).send({
      visibleDays: setting.visibleDays,
      referenceTime: setting.referenceTime,
      categoryColors: setting.categoryColors,
      // 한 번도 저장하지 않았으면 null(화면은 이 브라우저에 남은 값을 쓰고 서버에 올린다).
      hiddenCalendars: Array.isArray(setting.hiddenCalendars) ? setting.hiddenCalendars : null,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
