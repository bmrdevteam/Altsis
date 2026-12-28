/**
 * DocIssueSetting namespace
 * @namespace Models.DocIssueSetting
 * @version 1.0.0
 *
 * @description 학교의 문서 발급 설정: 문서번호 규칙과 서명(직인) 목록. 없는 학교는 처음 값(services/docNumber.js DEFAULT_RULE)이다.
 * 서명 파일의 자리가 들어 있어 School이 아니라 따로 둔다 — School은 모든 구성원의 화면으로 내려간다.
 * | Indexes     | Properties |
 * | :-----      | ---------- |
 * | _id         | UNIQUE     |
 * | school_1    | UNIQUE     |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const signSchema = mongoose.Schema(
  {
    label: { type: String, required: true },
    key: { type: String, required: true },
    height: { type: Number, default: 18 },
    originalName: String,
    updatedBy: { userId: String, userName: String },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

/**
 * @memberof Models.DocIssueSetting
 * @typedef TDocIssueSetting
 *
 * @prop {ObjectId} school
 * @prop {Object} number - { format, digits, startMonth }; 뜻은 services/docNumber.js
 * @prop {Object[]} signs - { label, key, height(mm), originalName, updatedBy, updatedAt }; 양식은 label로 가리킨다
 */
const docIssueSettingSchema = mongoose.Schema(
  {
    school: { type: mongoose.Types.ObjectId, required: true },
    number: {
      format: String,
      digits: Number,
      startMonth: Number,
    },
    signs: { type: [signSchema], default: [] },
  },
  { timestamps: true }
);

docIssueSettingSchema.index({ school: 1 }, { unique: true });

export const DocIssueSetting = (dbName) => conn[dbName].model("DocIssueSetting", docIssueSettingSchema);
