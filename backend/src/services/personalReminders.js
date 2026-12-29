/**
 * 본인 리마인더 읽기·고치기·완료·완료 되돌리기·지우기. 화면 API(controllers/reminders.js)와 Alter 도구(manage_reminder)가 같은 길로 저장한다(#1224).
 * 만들기는 personalPlannerWrites.createPersonalReminder.
 * 본인 것만 다룬다(user가 다르면 없는 것과 같다).
 */

import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { Reminder } from "../models/index.js";
import { trashNoteFiles } from "./noteFiles.js";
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

/**
 * 기본 목록: 끝내지 않은 리마인더 가운데 이미 지난 것과 24시간 안의 것(#2537).
 * 예전에는 지난 것 중 알림을 아직 안 보낸 것만 담아, 알림이 간 뒤 끝내지 않은 리마인더가 기본 목록에서 빠졌다.
 * @returns {Promise<object[]>}
 */
export const listSoonReminders = async (academyId, user, { now = new Date(), limit = OPEN_REMINDER_LIMIT } = {}) =>
  Reminder(academyId)
    .find({ user: user._id, completed: false, reminderTime: { $lte: new Date(now.getTime() + 24 * 60 * 60 * 1000) } })
    .sort({ reminderTime: 1 })
    .limit(Math.max(1, Math.min(OPEN_REMINDER_LIMIT, Number(limit) || OPEN_REMINDER_LIMIT)))
    .lean();

/**
 * 완료 표시한 본인 리마인더(최근 알림 시각 먼저). 완료 뒤에는 되돌리거나 지울 길이 없어 시험·잘못 만든 리마인더가 남았다(#1224 13라운드).
 * @returns {Promise<object[]>}
 */
export const listDoneReminders = async (academyId, user, { limit = OPEN_REMINDER_LIMIT } = {}) =>
  Reminder(academyId)
    .find({ user: user._id, completed: true })
    .sort({ reminderTime: -1 })
    .limit(Math.max(1, Math.min(OPEN_REMINDER_LIMIT, Number(limit) || OPEN_REMINDER_LIMIT)))
    .lean();

/** 본인 리마인더 하나. 남의 것이거나 없으면 null. */
export const findOwnReminder = async (academyId, user, id) => {
  if (!validId(id)) return null;
  return Reminder(academyId).findOne({ _id: id, user: user._id });
};

/** 큐의 시각을 리마인더에 맞춘다. 넣기 하나로 끝난다(schedulerQueue의 standaloneMember). */
const requeue = (academyId, reminder) =>
  registerStandaloneReminder(academyId, reminder).catch((err) => logger.error(`Failed to re-register reminder: ${err.message}`));

const dequeue = (academyId, reminder) =>
  removeStandaloneReminder(academyId, String(reminder._id)).catch((err) => logger.error(`Failed to remove reminder from queue: ${err.message}`));

/**
 * 고치기. patch: { title?, memo?, reminderTime?, files? }. 시각이 바뀌면 다시 알리도록 notified를 풀고 큐에 다시 넣는다.
 * @returns {Promise<object|null>} 고친 리마인더, 없으면 null
 */
export const updatePersonalReminder = async ({ academyId, user, id, patch = {} }) => {
  const reminder = await findOwnReminder(academyId, user, id);
  if (!reminder) return null;
  if (patch.title !== undefined) reminder.title = patch.title;
  if (patch.memo !== undefined) reminder.memo = patch.memo;
  if (patch.files !== undefined) reminder.files = patch.files;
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

/** 완료 되돌리기. 알림 시각이 아직 오지 않았으면 다시 알리도록 큐에 넣는다. @returns {Promise<object|null>} */
export const reopenPersonalReminder = async ({ academyId, user, id, now = new Date() }) => {
  const reminder = await findOwnReminder(academyId, user, id);
  if (!reminder) return null;
  reminder.completed = false;
  const ahead = new Date(reminder.reminderTime).getTime() > now.getTime();
  if (ahead) reminder.notified = false;
  await reminder.save();
  if (ahead) requeue(academyId, reminder);
  return reminder;
};

/**
 * 지우기. 메모지에 붙여 올린 파일도 휴지통에 넣는다(keepFiles면 두고 간다: 알림만 끄고 메모로 남길 때).
 * @returns {Promise<boolean>} 지웠으면 true
 */
export const deletePersonalReminder = async ({ academyId, user, id, keepFiles = false }) => {
  const reminder = await findOwnReminder(academyId, user, id);
  if (!reminder) return false;
  dequeue(academyId, reminder);
  await reminder.deleteOne();
  if (!keepFiles) await trashNoteFiles({ academyId, user }, reminder.files);
  return true;
};
