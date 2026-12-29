/**
 * Per-academy Alter audit log. expiresAt is the school-year retention date.
 * Mongo deletes the document when that date is reached.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterAuditLogSchema = mongoose.Schema(
  {
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    academyId: { type: String, default: "" },
    userId: { type: String, default: "" },
    role: { type: String, default: "" },
    skillId: { type: String, default: "" },
    kind: { type: String, default: "" },
    decision: { type: String, default: "" },
    reasonCode: { type: String, default: "" },
    conversationId: { type: String, default: "" },
    confirmationId: { type: String, default: "" },
    costEstimate: { type: Number },
    // 라우터 그림자 비교(decision "shadow")의 요약. 질문 글을 담는 칸은 두지 않는다(core/auditRetention.js).
    compare: { type: String, default: undefined },
    viewAcademyId: { type: String, default: "" },
    viewFrom: { type: String, default: "" },
    viewTo: { type: String, default: "" },
    taskId: { type: String, default: "" },
    stepId: { type: String, default: "" },
    check: { type: String, default: "" },
    // MCP 호출에 쓴 연결 토큰 id와 가린 접속 주소(마지막 칸 0). 채팅 기록은 빈 값.
    tokenId: { type: String, default: "" },
    clientIp: { type: String, default: "" },
    // 턴 기록(#875, decision "trace"): 단계 줄 { name, at, ms, modelCalls, error?, skipped? }과 붙은 턴 노트 id.
    stages: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    noteIds: { type: [String], default: undefined },
    // 턴 살핌(alter/core/turnProbe.js): 앞 문서·도구·끊김·초안 출처. 숫자와 꼬리표만.
    probe: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  { timestamps: false }
);

alterAuditLogSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
alterAuditLogSchema.index({ createdAt: -1 });
alterAuditLogSchema.index({ decision: 1, createdAt: -1 });

export const AlterAuditLog = (dbName) => conn[dbName].model("AlterAuditLog", alterAuditLogSchema);
