/**
 * DocIssue namespace
 * @namespace Models.DocIssue
 * @version 1.0.0
 *
 * @description 문서 발급본. 발급할 때의 양식·자료를 그대로 담아 두어, 기록·평가·학교 양식이 나중에 바뀌어도 같은 모습으로 열린다.
 * | Indexes                       | Properties        |
 * | :-----                        | ----------        |
 * | _id                           | UNIQUE            |
 * | school_1_no_1                 | UNIQUE; COMPOUND  |
 * | target.registration_1_form_1_edition_-1 | COMPOUND |
 * | target.user_1_issuedAt_-1     | COMPOUND          |
 */
import mongoose from "mongoose";
import encrypt from "mongoose-encryption";
import { encryptedProjection } from "../utils/encryptedProjection.js";
import { conn } from "../_database/mongodb/index.js";

const personSchema = mongoose.Schema(
  {
    user: mongoose.Types.ObjectId,
    userId: String,
    userName: String,
  },
  { _id: false }
);

/**
 * @memberof Models.DocIssue
 * @typedef TDocIssue
 *
 * @prop {ObjectId} school
 * @prop {string} schoolId
 * @prop {ObjectId} form - Form._id
 * @prop {string} formTitle
 * @prop {string} no - 발급번호 "2026-0001" (학교·연도마다 겹치지 않음)
 * @prop {number} edition - 같은 학생·같은 양식의 몇 번째 발급인지(1부터)
 * @prop {Object} target - { registration, user, userId, userName, grade }
 * @prop {Object} render - { form: { title, data }, dbData, filled }; 암호화되어 저장된다
 * @prop {Object[]} files - 발급 때 떠 둔 사진·파일 사본 { key, source, label, fieldLabel, originalName }
 * @prop {Object} from - { kind: "request"|"direct", request }
 * @prop {"issued"|"replaced"|"revoked"} status
 * @prop {Date} sourceAt - 발급 때 원천 자료(기록·수강)가 마지막으로 바뀐 때
 * @prop {Object} issuedBy
 * @prop {Date} issuedAt
 * @prop {Object} revokedBy
 * @prop {Date} revokedAt
 * @prop {string} reason - 취소 사유
 */
const docIssueSchema = mongoose.Schema(
  {
    school: { type: mongoose.Types.ObjectId, required: true },
    schoolId: String,
    form: { type: mongoose.Types.ObjectId, required: true },
    formTitle: String,
    no: { type: String, required: true },
    edition: { type: Number, default: 1 },
    target: {
      registration: { type: mongoose.Types.ObjectId, required: true },
      user: { type: mongoose.Types.ObjectId, required: true },
      userId: String,
      userName: String,
      grade: String,
    },
    render: { type: Object, default: {} },
    files: [
      {
        _id: false,
        key: String,
        source: String,
        label: String,
        fieldLabel: String,
        originalName: String,
      },
    ],
    from: {
      kind: { type: String, enum: ["request", "direct"], required: true },
      request: mongoose.Types.ObjectId,
    },
    status: {
      type: String,
      enum: ["issued", "replaced", "revoked"],
      default: "issued",
    },
    sourceAt: Date,
    issuedBy: personSchema,
    issuedAt: { type: Date, default: Date.now },
    revokedBy: personSchema,
    revokedAt: Date,
    reason: String,
  },
  { timestamps: true }
);

docIssueSchema.index({ school: 1, no: 1 }, { unique: true });
docIssueSchema.index({ "target.registration": 1, form: 1, edition: -1 });
docIssueSchema.index({ "target.user": 1, issuedAt: -1 });

docIssueSchema.plugin(encryptedProjection, { encryptedFields: ["render"] });
docIssueSchema.plugin(encrypt, {
  encryptionKey: process.env["ENCKEY_A"],
  signingKey: process.env["SIGKEY_A"],
  encryptedFields: ["render"],
});

export const DocIssue = (dbName) => conn[dbName].model("DocIssue", docIssueSchema);
