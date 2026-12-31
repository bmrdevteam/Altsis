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

/** 첫 페이지·도입으로 쓰는 홈페이지의 짧은 주소(/sites/<academyId>/<name>). name이 비면 그 학원의 대표 홈페이지 */
const frontSiteSchema = mongoose.Schema({ academyId: { type: String, required: true }, name: { type: String, default: "" } }, { _id: false });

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
 * @prop {string} aiApiKey - API로 조회할 수 없다
 * @prop {string} aiImageProvider - 그림 AI(gemini | openai | none). 비면 글 AI를 따른다
 * @prop {string} aiImageApiKey - 그림용 키. API로 조회할 수 없다
 * @prop {Object} emailSmtp - 비밀번호는 API로 조회할 수 없다
 * @prop {Object} serviceKeys - 외부 서비스 키(services/serviceKeys/catalog.js). 환경 변수 이름마다 감싼 값 하나. API로 조회할 수 없다
 * @prop {Object} serviceKeyDates - 서비스마다 { changeOn: 바꿀 날 "YYYY-MM-DD", noticed: 마지막으로 알린 단계 }
 * @prop {{ home?: Object, start?: Object }} front - Altsis 첫 페이지와 도입에 보일 홈페이지. 없으면 앱에 든 것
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
    aiApiKey: { type: String, select: false },
    aiImageProvider: { type: String, enum: ["", "gemini", "openai", "none"], default: "" },
    aiImageApiKey: { type: String, select: false },
    emailSmtp: { type: platformSmtpSchema, select: false },
    serviceKeys: { type: mongoose.Schema.Types.Mixed, select: false },
    serviceKeyDates: { type: mongoose.Schema.Types.Mixed },
    front: { home: { type: frontSiteSchema }, start: { type: frontSiteSchema } },
  },
  { timestamps: true }
);

export const PlatformSetting =
  process.env.NODE_ENV?.trim() !== "test"
    ? conn?.model("PlatformSetting", platformSettingSchema)
    : {};
