/**
 * DocIssueCounter namespace
 * @namespace Models.DocIssueCounter
 * @version 1.0.0
 *
 * @description 학교·연도별 발급번호 카운터(원자적 증가). AltFormDupCounter와 같은 방식.
 * | Indexes            | Properties        |
 * | :-----             | ----------        |
 * | _id                | UNIQUE            |
 * | school_1_year_1    | UNIQUE; COMPOUND  |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const docIssueCounterSchema = mongoose.Schema(
  {
    school: { type: mongoose.Types.ObjectId, required: true },
    year: { type: Number, required: true },
    seq: { type: Number, default: 0 },
  },
  { timestamps: true }
);

docIssueCounterSchema.index({ school: 1, year: 1 }, { unique: true });

export const DocIssueCounter = (dbName) =>
  conn[dbName].model("DocIssueCounter", docIssueCounterSchema);
