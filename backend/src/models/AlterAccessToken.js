/**
 * AlterAccessToken namespace
 * @namespace Models.AlterAccessToken
 * @description 외부 AI 클라이언트(MCP)용 개인 접근 토큰. 원문은 만들 때 한 번만 보여 주고 해시만 둔다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterAccessTokenSchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true, index: true },
    /** 토큰이 쓰는 학기. 만든 사람의 이 학기 권한을 그대로 쓴다. */
    season: { type: mongoose.Types.ObjectId, required: true },
    name: { type: String, default: "" },
    /** sha256(원문) hex. 원문은 저장하지 않는다. */
    tokenHash: { type: String, required: true, unique: true },
    /** 목록에서 알아보기 위한 앞 몇 글자. */
    hint: { type: String, default: "" },
    expiresAt: { type: Date, required: true },
    lastUsedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const AlterAccessToken = (dbName) =>
  conn[dbName].model("AlterAccessToken", alterAccessTokenSchema);
