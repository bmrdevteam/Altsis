/**
 * KeptEvaluation namespace
 * @namespace Models.KeptEvaluation
 *
 * @description 수강을 취소할 때 써 둔 평가를 따로 보관한 것(#2552). 같은 수업을 다시 신청하면 되살리고 지운다.
 * 평가 글은 수강 기록과 같은 열쇠로 암호화한다. 화면·API·Alter에는 내보내지 않는다.
 * | Indexes              | Properties       |
 * | :-----               | ----------       |
 * | _id                  | UNIQUE           |
 * | syllabus_1_student_1 | UNIQUE; COMPOUND |
 */
import mongoose from "mongoose";
import encrypt from "mongoose-encryption";
import { conn } from "../_database/mongodb/index.js";

const keptEvaluationSchema = mongoose.Schema(
  {
    syllabus: { type: mongoose.Types.ObjectId, required: true },
    student: { type: mongoose.Types.ObjectId, required: true },
    season: { type: mongoose.Types.ObjectId, index: true },
    school: { type: mongoose.Types.ObjectId, index: true },
    evaluation: Object,
  },
  { timestamps: true }
);

keptEvaluationSchema.index({ syllabus: 1, student: 1 }, { unique: true });

keptEvaluationSchema.plugin(encrypt, {
  encryptionKey: process.env["ENCKEY_E"],
  signingKey: process.env["SIGKEY_E"],
  encryptedFields: ["evaluation"],
});

export const KeptEvaluation = (dbName) => conn[dbName].model("KeptEvaluation", keptEvaluationSchema);
