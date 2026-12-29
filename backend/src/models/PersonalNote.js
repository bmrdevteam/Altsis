/**
 * PersonalNote namespace
 * @namespace Models.PersonalNote
 * @version 1.0.0
 *
 * @description 본인만 보는 메모지 가운데 알림이 없는 것. 알림이 있는 것은 Models.Reminder다.
 * 둘을 한 모델에 두지 않는 까닭: 리마인더를 읽는 곳(스케줄러·Alter·예전 버전의 화면)은 모두 시각이 있다고 본다.
 * | Indexes                          | Properties  |
 * | :-----                           | ----------  |
 * | _id                              | UNIQUE      |
 * | user_1_completed_1_createdAt_-1  | COMPOUND    |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";
import { noteFileSchema } from "./noteFileSchema.js";

/**
 * @memberof Models.PersonalNote
 * @typedef TPersonalNote
 *
 * @prop {ObjectId} _id
 * @prop {ObjectId} user - user._id
 * @prop {string} text - 파일만 붙였으면 빈 글
 * @prop {Object[]} files - 붙인 파일(noteFileSchema)
 * @prop {boolean} completed - 끝낸 것
 */
const personalNoteSchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true },
    text: { type: String, default: "" },
    files: { type: [noteFileSchema], default: [] },
    completed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

personalNoteSchema.index({ user: 1, completed: 1, createdAt: -1 });

export const PersonalNote = (dbName) => conn[dbName].model("PersonalNote", personalNoteSchema);
