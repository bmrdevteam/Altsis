import { Academy, User } from "../models/index.js";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { isSupportedLocale } from "../utils/locale.js";
import { timeZoneChange } from "../utils/schoolTime.js";
import { fail } from "../messages/sentences.js";

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyLanguage API
 * @description 학원의 언어 전환 스위치와 기본 언어, 학교 시간대를 정한다 (owner).
 * 스위치가 꺼진 학원은 언어 전환이 보이지 않고 화면은 한국어로만 나온다.
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/language"} req.url
 * @param {boolean} [req.body.i18nEnabled]
 * @param {"ko"|"en"} [req.body.defaultLocale]
 * @param {string|null} [req.body.timezone] IANA 이름. 빈 값이면 칸을 지운다(지정 안 함).
 * @returns {{ academy: TAcademy }}
 */
export const updateAcademyLanguage = async (req, res) => {
  try {
    const { i18nEnabled, defaultLocale, timezone } = req.body ?? {};
    const zone = timeZoneChange(timezone);
    if (i18nEnabled !== undefined && typeof i18nEnabled !== "boolean") {
      return res.status(400).send({ message: FIELD_INVALID("i18nEnabled") });
    }
    if (defaultLocale !== undefined && !isSupportedLocale(defaultLocale)) {
      return res.status(400).send({ message: FIELD_INVALID("defaultLocale") });
    }
    if (zone.kind === "invalid") {
      return res.status(400).send({ message: FIELD_INVALID("timezone") });
    }

    const academy = await Academy.findOne({ academyId: req.params.academyId });
    if (!academy) {
      return res.status(404).send({ message: __NOT_FOUND("academy") });
    }

    if (i18nEnabled !== undefined) academy.i18nEnabled = i18nEnabled;
    if (defaultLocale !== undefined) academy.defaultLocale = defaultLocale;
    if (zone.kind === "set") academy.timezone = zone.timezone;
    if (zone.kind === "clear") academy.timezone = undefined;
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.UserAPI
 * @function UUserLocale API
 * @description 내 화면 언어를 바꾼다. 학원 스위치가 켜져 있어야 한다.
 *
 * @param {"PUT"} req.method
 * @param {"/users/locale"} req.url
 * @param {"ko"|"en"} req.body.locale
 * @returns {{ locale: "ko"|"en" }}
 */
export const updateMyLocale = async (req, res) => {
  try {
    const locale = req.body?.locale;
    if (!isSupportedLocale(locale)) {
      return res.status(400).send({ message: FIELD_INVALID("locale") });
    }

    const academy = await Academy.findOne({ academyId: req.user.academyId });
    if (academy?.i18nEnabled !== true) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    await User(req.user.academyId).updateOne(
      { _id: req.user._id },
      { $set: { locale } }
    );

    return res.status(200).send({ locale });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
