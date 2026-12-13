/**
 * 교사가 만든 Alter 스킬. 절차문과 허용 읽기 도구만 담는다.
 * 고치면 이전 내용을 versions에 쌓아 되돌릴 수 있게 한다.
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
    // 마지막으로 내용을 저장한 사람. 판 기록에 누가 쓴 판인지 남긴다.
    editorName: { type: String, default: "" },
    // 고치기 전 내용. 새것이 뒤, 최대 10개(서비스의 CUSTOM_SKILL_LIMITS.versions).
    versions: {
      type: [
        {
          name: String,
          when: String,
          prompt: String,
          tools: [String],
          savedAt: Date,
          savedByName: String,
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

alterCustomSkillSchema.index({ school: 1, visibility: 1, owner: 1 });
alterCustomSkillSchema.index({ owner: 1, createdAt: -1 });

export const AlterCustomSkill = (dbName) =>
  conn[dbName].model("AlterCustomSkill", alterCustomSkillSchema);
