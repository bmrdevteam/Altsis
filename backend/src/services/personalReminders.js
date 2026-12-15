/**
 * 본인 리마인더 읽기·고치기·완료·지우기. 화면 API(controllers/reminders.js)와 Alter 도구(manage_reminder)가 같은 길로 저장한다(#1224).
 * 만들기는 personalPlannerWrites.createPersonalReminder.
 * 본인 것만 다룬다(user가 다르면 없는 것과 같다).
 */

import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { Reminder } from "../models/index.js";
import { registerStandaloneReminder, removeStandaloneReminder } from "./schedulerQueue.js";

export const OPEN_REMINDER_LIMIT = 100;

const validId = (id) => mongoose.isValidObjectId(String(id || ""));

/**
 * 끝내지 않은 본인 리마인더 전부(지난 것도, 24시간 밖도). 화면의 「24시간 이내」만으로는 만든 리마인더를 찾을 수 없었다(#1224).
 * @returns {Promise<object[]>}
 */
export const listOpenReminders = async (academyId, user, { limit = OPEN_REMINDER_LIMIT } = {}) =>
  Reminder(academyId)
    .find({ user: user._id, completed: false })
    .sort({ reminderTime: 1 })
    .limit(Math.max(1, Math.min(OPEN_REMINDER_LIMIT, Number(limit) || OPEN_REMINDER_LIMIT)))
    .lean();

/** 본인 리마인더 하나. 남의 것이거나 없으면 null. */
export const findOwnReminder = async (academyId, user, id) => {
  if (!validId(id)) return null;
  return Reminder(academyId).findOne({ _id: id, user: user._id });
};

const requeue = (academyId, reminder) => {
  removeStandaloneReminder(academyId, String(reminder._id)).catch((err) => logger.error(`Failed to remove old reminder from queue: ${err.message}`));
  registerStandaloneReminder(academyId, reminder).catch((err) => logger.error(`Failed to re-register reminder: ${err.message}`));
};

const dequeue = (academyId, reminder) =>
  removeStandaloneReminder(academyId, String(reminder._id)).catch((err) => logger.error(`Failed to remove reminder from queue: ${err.message}`));

/**
 * 고치기. patch: { title?, memo?, reminderTime? }. 시각이 바뀌면 다시 알리도록 notified를 풀고 큐에 다시 넣는다.
 * @returns {Promise<object|null>} 고친 리마인더, 없으면 null
 */
export const updatePersonalReminder = async ({ academyId, user, id, patch = {} }) => {
  const reminder = await findOwnReminder(academyId, user, id);
  if (!reminder) return null;
  if (patch.title !== undefined) reminder.title = patch.title;
  if (patch.memo !== undefined) reminder.memo = patch.memo;
  const moved = patch.reminderTime !== undefined;
  if (moved) {
    reminder.reminderTime = new Date(patch.reminderTime);
    reminder.notified = false;
  }
  await reminder.save();
  if (moved) requeue(academyId, reminder);
  return reminder;
};

/** 완료 표시. @returns {Promise<object|null>} */
export const completePersonalReminder = async ({ academyId, user, id }) => {
  const reminder = await findOwnReminder(academyId, user, id);
  if (!reminder) return null;
  reminder.completed = true;
  await reminder.save();
  dequeue(academyId, reminder);
  return reminder;
};

/** 지우기. @returns {Promise<boolean>} 지웠으면 true */
export const deletePersonalReminder = async ({ academyId, user, id }) => {
  const reminder = await findOwnReminder(academyId, user, id);
  if (!reminder) return false;
  dequeue(academyId, reminder);
  await reminder.deleteOne();
  return true;
};
