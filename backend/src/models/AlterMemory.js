/**
 * 사용자가 명시적으로 저장한 Alter 기억. 본인만 읽고 고치고 지운다.
 * kind school은 학교 맥락(#878): 그 학교 관리자가 쓰고 그 학교 사용자 모두의 Alter가 읽는다. user는 쓴 사람이다.
 * expiresAt은 감사 로그와 같은 학년도 보존 규칙이다(다음 학년도 끝).
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterMemorySchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true },
    school: { type: mongoose.Types.ObjectId },
    kind: { type: String, enum: ["preference", "context", "school"], default: "context" },
    content: { type: String, required: true, maxlength: 500 },
    source: { type: String, enum: ["user", "confirmed"], default: "user" },
    conversationId: { type: String, default: "" },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

alterMemorySchema.index({ user: 1, createdAt: -1 });
alterMemorySchema.index({ school: 1, kind: 1, createdAt: -1 });
alterMemorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AlterMemory = (dbName) => conn[dbName].model("AlterMemory", alterMemorySchema);
