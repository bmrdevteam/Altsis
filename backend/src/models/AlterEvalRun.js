/**
 * AlterEvalRun namespace
 * @namespace Models.AlterEvalRun
 * @description 시험 서버가 직접 돌린 Alter 측정 회차(alter/eval/live/serverLiveRun.js). 답 원문·채점·비용을 둔다.
 * 시험 서버에서만 켜진다(ALTER_EVAL_RUNS=on). 30일 뒤 지워진다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterEvalRunSchema = mongoose.Schema(
  {
    academyId: { type: String, default: "" },
    set: { type: String, required: true },
    season: { type: mongoose.Types.ObjectId, required: true },
    user: { type: mongoose.Types.ObjectId, default: null },
    status: { type: String, enum: ["running", "done", "failed", "interrupted"], default: "running" },
    caseIds: { type: [String], default: [] },
    /** 문제별 채점과 턴 기록(caseRun.runEvalCase 결과에서 판정 묶음만 뺀 것). 다시 쓴 결과는 reused: true. */
    results: { type: [mongoose.Schema.Types.Mixed], default: [] },
    reusedFrom: { type: mongoose.Types.ObjectId, default: null },
    /** 이 회차에만 쓴 모델·추론 강도 { model?, effort? } (services/aiRunOverride.js). 없으면 학원 설정 그대로. */
    ai: { type: mongoose.Schema.Types.Mixed, default: undefined },
    summary: { type: mongoose.Schema.Types.Mixed, default: null },
    error: { type: String, default: "" },
    startedAt: { type: Date, default: Date.now },
    heartbeatAt: { type: Date, default: Date.now },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
alterEvalRunSchema.index({ set: 1, status: 1, finishedAt: -1 });
alterEvalRunSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const AlterEvalRun = (dbName) => conn[dbName].model("AlterEvalRun", alterEvalRunSchema);
