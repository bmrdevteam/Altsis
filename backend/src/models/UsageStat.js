/**
 * UsageStat namespace
 * @namespace Models.UsageStat
 *
 * @description 하루 사용량을 무엇이 썼는지로 나눈 줄. 합계는 RequestStat에 있다.
 *
 * | kind  | key                          | 채우는 곳                    |
 * |-------|------------------------------|------------------------------|
 * | user  | 계정 _id                     | services/usage/meter.js      |
 * | mcp   | 연결(토큰) id                | services/usage/meter.js      |
 * | file  | 저장 분류(chat, drive, …)    | services/usage/logJob.js(S3) |
 * | visit | person, other, bot:<봇 이름> | services/usage/logJob.js(CloudFront) |
 *
 * 날짜는 RequestStat과 같은 UTC 날짜다. 누가 언제 얼마나 썼는지가 남으므로 90일 뒤 저절로 지운다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

export const USAGE_KINDS = ["user", "mcp", "file", "visit"];

const KEEP_DAYS = 90;

/** 이 날짜(UTC 「YYYY-MM-DD」)의 줄을 지울 때 */
export const usageExpiry = (date) => new Date(Date.parse(`${date}T00:00:00Z`) + KEEP_DAYS * 24 * 60 * 60 * 1000);

const usageStatSchema = mongoose.Schema({
  date: { type: String, required: true },
  kind: { type: String, enum: USAGE_KINDS, required: true },
  key: { type: String, required: true },
  /** mcp: 연결한 사람 */
  user: { type: mongoose.Types.ObjectId },
  /** mcp: 앱이나 토큰의 이름 */
  name: { type: String },
  count: { type: Number, default: 0 },
  bytes: { type: Number, default: 0 },
  /** 1분에 가장 많이 부른 수(user, mcp). 사람이 아닌 것은 이 값이 크다. */
  peak: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});

usageStatSchema.index({ date: 1, kind: 1, key: 1 }, { unique: true });
usageStatSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const UsageStat = (dbName) => conn[dbName].model("UsageStat", usageStatSchema);
