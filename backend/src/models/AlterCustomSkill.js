/**
 * 교사가 만든 Alter 스킬. 절차문과 허용 읽기 도구만 담는다.
 * 공개 범위는 AI 라이브러리와 같다: personal(본인), shared(학교 교사), school(학교 공식, 관리자).
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterCustomSkillSchema = mongoose.Schema(
  {
    school: { type: mongoose.Types.ObjectId, required: true },
    visibility: { type: String, enum: ["school", "shared", "personal"], default: "personal" },
    owner: { type: mongoose.Types.ObjectId, required: true },
    ownerName: { type: String, default: "" },
    name: { type: String, required: true, maxlength: 40 },
    when: { type: String, default: "", maxlength: 200 },
    prompt: { type: String, required: true, maxlength: 2000 },
    tools: { type: [String], default: [] },
  },
  { timestamps: true }
);

alterCustomSkillSchema.index({ school: 1, visibility: 1, owner: 1 });
alterCustomSkillSchema.index({ owner: 1, createdAt: -1 });

export const AlterCustomSkill = (dbName) =>
  conn[dbName].model("AlterCustomSkill", alterCustomSkillSchema);
