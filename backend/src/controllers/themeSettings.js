/**
 * ThemeSettings Controller namespace
 * @namespace APIs.ThemeSettingsAPI
 */

import { logger } from "../log/logger.js";
import { getOrCreateThemeSetting } from "../services/themeSettings.js";
import {
  MAX_CUSTOM_THEMES,
  MAX_THEME_NAME_LENGTH,
  applyCustomThemeUpdate,
  resolveCustomThemes,
} from "../utils/themeLibrary.js";
import { fail, sentence } from "../messages/sentences.js";

/** 테마 목록 오류 코드(utils/themeLibrary.js) → 문장 종류와 값. */
const THEME_LIST_ERROR_KINDS = {
  INVALID_THEME_LIST: ["themeListInvalid"],
  THEME_LIST_EMPTY: ["themeListEmpty"],
  TOO_MANY_THEMES: ["tooManyThemes", { n: MAX_CUSTOM_THEMES }],
  INVALID_THEME: ["themeFormatInvalid"],
  INVALID_THEME_ID: ["themeIdInvalid"],
  DUPLICATE_THEME_ID: ["themeIdDuplicate"],
  INVALID_THEME_NAME: ["themeNameLength", { n: MAX_THEME_NAME_LENGTH }],
  INVALID_THEME_COLORS: ["themeColorsInvalid"],
  ACTIVE_THEME_NOT_FOUND: ["activeThemeNotFound"],
};

const themeListError = (error) => {
  const colorKey = error.startsWith("INVALID_COLOR:") ? error.slice("INVALID_COLOR:".length) : null;
  return sentence(...(THEME_LIST_ERROR_KINDS[error] ?? (colorKey !== null ? ["invalidColorValue", { key: colorKey }] : ["themeListUnsavable"])));
};

/** 응답 모양을 한곳에서 만든다 (조회·수정 공통) */
const toResponse = (setting) => {
  const { customThemes, activeCustomThemeId } = resolveCustomThemes(setting);
  const active = customThemes.find((t) => t.id === activeCustomThemeId);
  return {
    selectedTheme: setting.selectedTheme,
    colors: active.colors,
    customThemes,
    activeCustomThemeId,
    designStyle: setting.designStyle,
  };
};

const VALID_DESIGN_STYLES = ["classic", "modern"];

const VALID_THEMES = [
  "light",
  "dark",
  "high-contrast",
  "sepia",
  "warm",
  "system",
  "custom",
];

/**
 * @memberof APIs.ThemeSettingsAPI
 * @function RThemeSettings API
 * @description 테마 설정 조회 API
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"GET"} req.method
 * @param {"/theme-settings/settings"} req.url
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {string} res.selectedTheme - 선택된 테마
 * @param {Object} res.colors - 지금 쓰는 사용자 정의 테마의 색
 * @param {Object[]} res.customThemes - 사용자 정의 테마 목록
 * @param {string} res.activeCustomThemeId - 지금 쓰는 사용자 정의 테마 id
 * @param {string?} res.designStyle - 화면 모양
 */
export const getSettings = async (req, res) => {
  try {
    const setting = await getOrCreateThemeSetting(req.user.academyId, req.user);

    return res.status(200).send(toResponse(setting));
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.ThemeSettingsAPI
 * @function UThemeSettings API
 * @description 테마 설정 수정 API
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"PUT"} req.method
 * @param {"/theme-settings/settings"} req.url
 *
 * @param {Object} req.body
 * @param {string?} req.body.selectedTheme - 선택된 테마
 * @param {Object?} req.body.colors - 지금 쓰는 사용자 정의 테마의 색 (예전 화면 호환)
 * @param {Object[]?} req.body.customThemes - 사용자 정의 테마 목록 전체 (보내면 통째로 바뀜)
 * @param {string?} req.body.activeCustomThemeId - 지금 쓸 사용자 정의 테마 id
 * @param {string?} req.body.designStyle - 화면 모양 ("classic" | "modern")
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {string} res.selectedTheme - 수정된 선택 테마
 * @param {Object} res.colors - 지금 쓰는 사용자 정의 테마의 색
 * @param {Object[]} res.customThemes - 사용자 정의 테마 목록
 * @param {string} res.activeCustomThemeId - 지금 쓰는 사용자 정의 테마 id
 * @param {string?} res.designStyle - 수정된 화면 모양
 */
export const updateSettings = async (req, res) => {
  try {
    const setting = await getOrCreateThemeSetting(req.user.academyId, req.user);

    // Update selectedTheme
    if (req.body.selectedTheme) {
      if (!VALID_THEMES.includes(req.body.selectedTheme)) {
        return fail(res, 400, "invalidTheme");
      }
      setting.selectedTheme = req.body.selectedTheme;
    }

    // Update designStyle (color theme and style are chosen separately)
    if (req.body.designStyle !== undefined) {
      if (!VALID_DESIGN_STYLES.includes(req.body.designStyle)) {
        return fail(res, 400, "invalidStyle");
      }
      setting.designStyle = req.body.designStyle;
    }

    // 사용자 정의 테마 목록 (예전 사용자는 「내 테마」 하나에서 출발)
    const listResult = applyCustomThemeUpdate(
      resolveCustomThemes(setting),
      req.body
    );
    if (!listResult.ok) {
      return res
        .status(400)
        .send(themeListError(listResult.error));
    }
    const { customThemes, activeCustomThemeId } = listResult;

    const active = customThemes.find((t) => t.id === activeCustomThemeId);
    setting.customThemes = customThemes;
    setting.activeCustomThemeId = activeCustomThemeId;
    // colors는 지금 쓰는 테마의 사본으로 둔다 (예전 화면·다른 기기 호환)
    setting.colors = active.colors;
    setting.markModified("colors");
    setting.markModified("customThemes");

    await setting.save();

    return res.status(200).send(toResponse(setting));
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
