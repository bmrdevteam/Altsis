/**
 * PlatformSetting namespace
 * @namespace Models.PlatformSetting
 * @version 1.0.0
 *
 * @description 소유자(플랫폼) 기본 설정. 루트 DB에 단 하나(key="default")만 둔다.
 * 아카데미가 자체 키·메일을 등록하지 않으면 여기 값을 기본으로 쓴다.
 * | Indexes | Properties |
 * | :-----  | ---------- |
 * | key_1   | UNIQUE     |
 */
import mongoose from "mongoose";
import { root as conn } from "../_database/mongodb/root.js";

/** 싱글턴 문서 키 */
export const PLATFORM_SETTING_KEY = "default";

const platformSmtpSchema = mongoose.Schema(
  {
    host: { type: String, default: "" },
    port: { type: Number, default: 587 },
    secure: { type: Boolean, default: false },
    user: { type: String, default: "" },
    pass: { type: String, default: "" },
    from: { type: String, default: "" },
  },
  { _id: false }
);

/**
 * @memberof Models.PlatformSetting
 * @typedef TPlatformSetting
 *
 * @prop {string} key="default"
 * @prop {string} aiProvider - openai | anthropic | gemini
 * @prop {string} aiModel
 * @prop {string} aiUpperModel - 고급 모델. 비면 첫 후보, "none"이면 쓰지 않음
 * @prop {string} aiApiKey - API로 조회할 수 없다
 * @prop {Object} emailSmtp - 비밀번호는 API로 조회할 수 없다
 */
const platformSettingSchema = mongoose.Schema(
  {
    key: { type: String, unique: true, default: PLATFORM_SETTING_KEY },
    aiProvider: {
      type: String,
      enum: ["openai", "anthropic", "gemini"],
      default: "openai",
    },
    aiModel: { type: String, default: "" },
    aiUpperModel: { type: String, default: "" },
    aiApiKey: { type: String, select: false },
    emailSmtp: { type: platformSmtpSchema, select: false },
  },
  { timestamps: true }
);

export const PlatformSetting =
  process.env.NODE_ENV?.trim() !== "test"
    ? conn?.model("PlatformSetting", platformSettingSchema)
    : {};
