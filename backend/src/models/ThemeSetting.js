/**
 * ThemeSetting namespace
 * @namespace Models.ThemeSetting
 * @version 1.0.0
 *
 * @description 사용자 테마 설정
 * | Indexes    | Properties  |
 * | :-----     | ----------  |
 * | _id        | UNIQUE      |
 * | user_1     | UNIQUE      |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";
import { DEFAULT_SELECTED_THEME } from "../utils/themeLibrary.js";

/**
 * @memberof Models.ThemeSetting
 * @typedef TThemeColors
 *
 * @prop {string} primaryColor - 주 브랜드 색상
 * @prop {string} backgroundColor - 페이지 배경색
 * @prop {string} componentColor - 컴포넌트 배경색
 * @prop {string} textColor - 기본 텍스트 색상
 * @prop {string} accentColor - 강조/하이라이트 색상
 * @prop {string} successColor - 성공 상태 색상
 * @prop {string} errorColor - 오류 상태 색상
 */
const colorsSchema = mongoose.Schema(
  {
    primaryColor: { type: String, default: "#313775" },
    backgroundColor: { type: String, default: "#ffffff" },
    componentColor: { type: String, default: "#f5f5f5" },
    textColor: { type: String, default: "#000000" },
    accentColor: { type: String, default: "#007aff" },
    successColor: { type: String, default: "#52c41a" },
    errorColor: { type: String, default: "#ff4d4f" },
  },
  { _id: false }
);

const colorsDefault = {
  primaryColor: "#313775",
  backgroundColor: "#ffffff",
  componentColor: "#f5f5f5",
  textColor: "#000000",
  accentColor: "#007aff",
  successColor: "#52c41a",
  errorColor: "#ff4d4f",
};

/**
 * @memberof Models.ThemeSetting
 * @typedef TCustomTheme
 *
 * @prop {string} id - 테마 id (사용자 안에서만 겹치지 않음)
 * @prop {string} name - 테마 이름 (최대 30자)
 * @prop {TThemeColors} colors - 색 7개
 * @prop {Object?} recipe - 간단 설정 값 { base: "light"|"dark", tint: "soft"|"normal"|"strong" }. 세부 조정한 테마는 null
 */
const customThemeSchema = mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    colors: { type: colorsSchema, required: true },
    recipe: {
      type: new mongoose.Schema(
        {
          base: { type: String, enum: ["light", "dark"] },
          tint: { type: String, enum: ["soft", "normal", "strong"] },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { _id: false }
);

/**
 * @memberof Models.ThemeSetting
 * @typedef TThemeSetting
 *
 * @prop {ObjectId} _id
 * @prop {ObjectId} user - user._id
 * @prop {string} userId - user.userId
 * @prop {string} userName - user.userName
 * @prop {string} selectedTheme - 선택된 테마 ("light" | "dark" | "high-contrast" | "sepia" | "warm" | "system" | "custom")
 * @prop {TThemeColors} colors - 지금 쓰는 사용자 정의 테마의 색 (예전 화면 호환용 사본)
 * @prop {TCustomTheme[]} customThemes - 사용자 정의 테마 목록 (최대 12개). 비어 있으면 colors를 「내 테마」로 본다
 * @prop {string?} activeCustomThemeId - 지금 쓰는 사용자 정의 테마 id
 * @prop {string?} designStyle - 화면 모양 ("classic" | "modern"). 색 테마와 따로 고름. 없으면 화면이 정함
 */
const themeSettingSchema = mongoose.Schema(
  {
    user: {
      type: mongoose.Types.ObjectId,
      required: true,
      unique: true,
    },
    userId: {
      type: String,
      required: true,
    },
    userName: {
      type: String,
      required: true,
    },
    selectedTheme: {
      type: String,
      default: DEFAULT_SELECTED_THEME,
    },
    colors: {
      type: colorsSchema,
      default: colorsDefault,
    },
    customThemes: {
      type: [customThemeSchema],
      default: [],
    },
    activeCustomThemeId: {
      type: String,
    },
    // 기본값을 두지 않는다: 고른 적 없는 사용자는 화면이 정한다 (예전 warm 사용자 → modern)
    designStyle: {
      type: String,
      enum: ["classic", "modern"],
    },
  },
  { timestamps: true }
);

themeSettingSchema.index({ user: 1 }, { unique: true });

export const ThemeSetting = (dbName) => {
  return conn[dbName].model("ThemeSetting", themeSettingSchema);
};
