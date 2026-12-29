/**
 * FormReminder namespace
 * @namespace Models.FormReminder
 *
 * @description 활동의 제출 요청을 누가 언제 누구에게 보냈는지. 보낸 사람에게 결과를 알릴 시각(followupAt)도 여기 둔다:
 * 알림 큐(Redis)는 서버를 켤 때마다 비우고 다시 만들고, 받은 알림은 확인하면 지워져 둘 다 기록이 되지 못한다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

/**
 * @memberof Models.FormReminder
 * @typedef TFormReminder
 *
 * @prop {ObjectId} form - altForm._id
 * @prop {ObjectId} sender - 보낸 사람(user._id)
 * @prop {ObjectId[]} to - 요청을 받은 사람. 결과를 알리기 전에 다시 보냈으면 앞선 요청의 사람까지
 * @prop {number} count - 이번에 보낸 사람 수
 * @prop {Date} sentAt
 * @prop {Date|null} followupAt - 결과를 알릴 시각. 알릴 것이 없거나 이미 알렸으면 null
 */
const formReminderSchema = mongoose.Schema({
  form: { type: mongoose.Types.ObjectId, required: true },
  sender: { type: mongoose.Types.ObjectId, required: true },
  to: { type: [mongoose.Types.ObjectId], default: [] },
  count: { type: Number, default: 0 },
  sentAt: { type: Date, required: true },
  followupAt: { type: Date, default: null },
});

formReminderSchema.index({ sender: 1, form: 1, sentAt: -1 });
formReminderSchema.index({ followupAt: 1 });

export const FormReminder = (dbName) => {
  return conn[dbName].model("FormReminder", formReminderSchema);
};
