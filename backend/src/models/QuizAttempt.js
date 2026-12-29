/**
 * QuizAttempt namespace
 * @namespace Models.QuizAttempt
 *
 * @description 시험(퀴즈)을 푸는 한 사람의 응시. 활동마다 한 사람에 하나다.
 * 답은 여기에 두지 않는다: 푸는 동안의 답은 AltSheetRow의 초안(isDraft)에 있고, 내면 그 행이 응답이 된다.
 * | Indexes                    | Properties        |
 * | :-----                     | ----------        |
 * | form_1_user_1              | UNIQUE            |
 * | user_1_submittedAt_1       |                   |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

/**
 * @memberof Models.QuizAttempt
 * @typedef TQuizAttempt
 *
 * @prop {ObjectId} form
 * @prop {ObjectId} user
 * @prop {string} userId
 * @prop {string} userName
 * @prop {ObjectId} [row] - 답이 담긴 AltSheetRow
 * @prop {Date} [startedAt] - 서버가 적은 시작 시각. 시작하기 전에 시간을 더 준 사람은 비어 있다.
 * @prop {number} extraMinutes - 이 사람에게 더 준 시간(분)
 * @prop {number} seed - 문항·보기 순서를 섞는 씨앗. 새로고침하거나 다른 기기로 열어도 같은 순서다.
 * @prop {{ at: Date, backAt?: Date }[]} leaves - 화면을 벗어난 때와 돌아온 때
 * @prop {Date} [submittedAt]
 * @prop {string} [submittedBy] - person | time
 */
const quizAttemptSchema = mongoose.Schema(
  {
    form: { type: mongoose.Types.ObjectId, required: true },
    user: { type: mongoose.Types.ObjectId, required: true },
    userId: String,
    userName: String,
    row: mongoose.Types.ObjectId,
    startedAt: Date,
    extraMinutes: { type: Number, default: 0 },
    seed: { type: Number, default: 0 },
    leaves: { type: [{ _id: false, at: { type: Date, required: true }, backAt: Date }], default: [] },
    submittedAt: Date,
    submittedBy: { type: String, enum: ["person", "time"] },
  },
  { timestamps: true }
);

quizAttemptSchema.index({ form: 1, user: 1 }, { unique: true });
quizAttemptSchema.index({ user: 1, submittedAt: 1 });

export const QuizAttempt = (dbName) => conn[dbName].model("QuizAttempt", quizAttemptSchema);
