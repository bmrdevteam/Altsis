/**
 * Attendance namespace
 * @namespace Models.Attendance
 * @version 1.0.0
 *
 * @description 수업 출석부. 수업·날짜·학생마다 한 줄.
 * | Indexes      | Properties  |
 * | :-----       | ----------  |
 * | _id          | UNIQUE      |
 * | syllabus_1_date_1_student_1  | UNIQUE; COMPOUND      |
 * | syllabus_1_student_1  | COMPOUND      |
 */

import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";
import encrypt from "mongoose-encryption";
import { encryptedProjection } from "../utils/encryptedProjection.js";
import { ATTENDANCE_REASONS, ATTENDANCE_STATUSES } from "../services/attendanceRules.js";

/**
 * @memberof Models.Attendance
 * @typedef TAttendance
 *
 * @prop {ObjectId} _id
 * @prop {ObjectId} syllabus - syllabus._id
 * @prop {ObjectId} season - syllabus.season
 * @prop {ObjectId} school - syllabus.school
 * @prop {ObjectId} student - 학생(user)._id
 * @prop {string} date - 수업 날짜 "YYYY-MM-DD"
 * @prop {string} status - present | late | early | absent
 * @prop {string} reason - 출석이 아닐 때 사유: sick | unexcused | other | ""
 * @prop {string} memo - 메모. 건강 정보가 들어갈 수 있어 암호화해 저장한다
 * @prop {ObjectId} updatedBy - 마지막으로 입력한 교사(user)._id
 */
const attendanceSchema = mongoose.Schema(
  {
    syllabus: { type: mongoose.Types.ObjectId, required: true },
    season: mongoose.Types.ObjectId,
    school: mongoose.Types.ObjectId,
    student: { type: mongoose.Types.ObjectId, required: true },
    date: { type: String, required: true },
    status: { type: String, enum: ATTENDANCE_STATUSES, required: true },
    reason: { type: String, enum: ["", ...ATTENDANCE_REASONS], default: "" },
    memo: String,
    updatedBy: mongoose.Types.ObjectId,
  },
  { timestamps: true }
);

attendanceSchema.index({ syllabus: 1, date: 1, student: 1 }, { unique: true });
attendanceSchema.index({ syllabus: 1, student: 1 });

attendanceSchema.plugin(encryptedProjection, { encryptedFields: ["memo"] });
attendanceSchema.plugin(encrypt, {
  encryptionKey: process.env["ENCKEY_E"],
  signingKey: process.env["SIGKEY_E"],
  encryptedFields: ["memo"],
});

export const Attendance = (dbName) => {
  return conn[dbName].model("Attendance", attendanceSchema);
};
