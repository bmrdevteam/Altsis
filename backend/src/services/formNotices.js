/**
 * 교사에게 가는 활동 알림 둘: 마감이 다가온다는 알림과, 제출 요청을 보낸 뒤 몇 명이 냈는지 알림.
 * 큐 항목의 모양·등록·발송을 여기 모으고, 스케줄러(services/scheduler.js)는 도래한 항목을 넘기기만 한다.
 * 울릴 때 활동과 제출을 다시 읽으므로, 그 사이 마감이 바뀌었거나 다 냈으면 보내지 않는다.
 */
import { AltForm, FormReminder, Syllabus, User } from "../models/index.js";
import { client } from "../_database/redis/index.js";
import { conn } from "../_database/mongodb/index.js";
import { logger } from "../log/logger.js";
import { notices } from "../notices/catalog.js";
import { schoolTimeZone } from "../utils/schoolTime.js";
import { closesToday, deadlineNoticeAt, followupAt, wantsDeadlineNotice } from "../utils/formNoticeTimes.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";
import { canViewAllRows } from "./altForms.js";
import { boardAccess } from "./boardAccess.js";
import { tallySubmissions } from "./formRespondents.js";
import { loadLiveFormBoard } from "./liveFormBoard.js";
import { settleParentAccount } from "./parentAccounts.js";
import { sendAutoNotification } from "./notifications.js";

const REMINDERS_KEY = "scheduler:reminders";

/** 큐 항목. 시각을 넣지 않아 활동(또는 요청) 하나에 늘 같은 글이라, 다시 넣으면 시각만 바뀐다. */
const memberOf = (academyId, type, id) => JSON.stringify({ academyId, type, id: String(id) });

export const isFormNotice = (type) => type === "formDeadline" || type === "formFollowup";

const asTo = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });

/** 마감 알림을 큐에 넣거나(시각이 있으면) 뺀다. 활동을 만들고 고치고 지울 때마다 부른다. */
export const syncFormDeadlineNotice = async (academyId, form, { zone, now = new Date() } = {}) => {
  try {
    const member = memberOf(academyId, "formDeadline", form._id);
    const at = wantsDeadlineNotice(form) ? deadlineNoticeAt(form.settings, now, zone ?? (await loadSchoolTimeZone(academyId))) : null;
    if (at) await client.v4.zAdd(REMINDERS_KEY, { score: at.getTime(), value: member });
    else await client.v4.zRem(REMINDERS_KEY, member);
  } catch (err) {
    logger.error(`syncFormDeadlineNotice failed: ${err.message}`);
  }
};

/**
 * 제출 요청을 적고, 결과를 알릴 시각을 큐에 넣는다.
 * 결과를 알리기 전에 같은 활동에 다시 보냈으면 요청 하나로 묶는다(받은 사람은 합치고 시각은 새로 셈한다).
 */
export const recordFormReminder = async ({ academyId, form, sender, toUserList, now = new Date() }) => {
  try {
    const at = followupAt(now, form.settings?.closeAt, await loadSchoolTimeZone(academyId));
    const pending = { form: form._id, sender: sender._id, followupAt: { $ne: null } };
    const earlier = await FormReminder(academyId).find(pending).lean();
    const to = new Set([...earlier.flatMap((row) => row.to || []), ...toUserList.map((row) => row.user)].map(String));
    if (earlier.length) await FormReminder(academyId).updateMany(pending, { $set: { followupAt: null } });
    const row = await FormReminder(academyId).create({
      form: form._id, sender: sender._id, to: [...to], count: toUserList.length, sentAt: now, followupAt: at,
    });
    if (at) await client.v4.zAdd(REMINDERS_KEY, { score: at.getTime(), value: memberOf(academyId, "formFollowup", row._id) });
  } catch (err) {
    // 알림은 이미 갔다. 결과 알림을 못 잡아도 보내기는 성공이다.
    logger.error(`recordFormReminder failed: ${err.message}`);
  }
};

/** 서버를 켤 때 큐를 다시 채운다(schedulerQueue.js syncAllToRedis 다음). */
export const syncFormNotices = async (academies) => {
  const now = new Date();
  for (const academy of academies) {
    const { academyId } = academy;
    if (!conn[academyId]) continue;
    try {
      const forms = await AltForm(academyId)
        .find({ isActive: true, isDraft: { $ne: true }, "settings.closeAt": { $gt: now } })
        .select("isActive isDraft settings")
        .lean();
      const zone = schoolTimeZone({ academy });
      for (const form of forms) await syncFormDeadlineNotice(academyId, form, { zone, now });
      const waiting = await FormReminder(academyId).find({ followupAt: { $gt: now } }).select("followupAt").lean();
      for (const row of waiting) {
        await client.v4.zAdd(REMINDERS_KEY, { score: row.followupAt.getTime(), value: memberOf(academyId, "formFollowup", row._id) });
      }
    } catch (err) {
      logger.error(`syncFormNotices failed for academy ${academyId}: ${err.message}`);
    }
  }
};

/** 마감 알림을 받을 사람: 만든 사람과, 수업 보드면 그 수업의 교사들. 응답을 모두 볼 수 있는 사람만. */
export const deadlineNoticeUsers = async (academyId, form, board) => {
  const ids = new Set([form.creator].filter(Boolean).map(String));
  if (board.syllabus) {
    const syllabus = await Syllabus(academyId).findById(board.syllabus).select("user teachers").lean();
    for (const id of [syllabus?.user, ...(syllabus?.teachers || []).map((teacher) => teacher._id)]) if (id) ids.add(String(id));
  }
  const users = await User(academyId).find({ _id: { $in: [...ids] } }).lean();
  await Promise.all(users.map((user) => settleParentAccount(academyId, user)));
  const allowed = await Promise.all(
    users.map(async (user) => canViewAllRows(form, board, user, await boardAccess(academyId, board, user)))
  );
  return users.filter((_, i) => allowed[i]);
};

const sendDeadline = async (academyId, formId, dueAt) => {
  const { form, board } = await loadLiveFormBoard(academyId, formId, { lean: true });
  if (!form || !wantsDeadlineNotice(form)) return;
  const zone = await loadSchoolTimeZone(academyId);
  // 큐에 넣은 뒤 마감이 바뀌었으면 새 시각으로 다시 넣고 이번에는 울리지 않는다.
  if (deadlineNoticeAt(form.settings, dueAt - 1, zone)?.getTime() !== dueAt) return syncFormDeadlineNotice(academyId, form, { zone });
  const { ids, missingIds } = await tallySubmissions(academyId, form, board);
  if (!missingIds.length) return;
  const users = await deadlineNoticeUsers(academyId, form, board);
  await sendAutoNotification({
    academyId,
    toUserList: users.map(asTo),
    notificationType: "formDeadline",
    schoolId: board.school,
    ...notices.formDeadline({ formTitle: form.title, today: closesToday(form.settings.closeAt, dueAt, zone), total: ids.length, missing: missingIds.length }),
    relatedEntity: { type: "altForm", id: form._id },
  });
};

const sendFollowup = async (academyId, reminderId) => {
  const row = await FormReminder(academyId).findOneAndUpdate({ _id: reminderId, followupAt: { $ne: null } }, { $set: { followupAt: null } }).lean();
  if (!row) return;
  try {
    const { form, board } = await loadLiveFormBoard(academyId, row.form, { lean: true });
    const sender = form && !form.isDraft && (await User(academyId).findById(row.sender).lean());
    // 그 사이 활동을 지웠거나 응답을 볼 권한이 없어졌으면 알리지 않는다.
    if (sender) await settleParentAccount(academyId, sender);
    if (!sender || !canViewAllRows(form, board, sender, await boardAccess(academyId, board, sender))) return;
    const { missingIds } = await tallySubmissions(academyId, form, board);
    const missing = new Set(missingIds);
    const asked = row.to.map(String);
    const waiting = asked.filter((id) => missing.has(id)).length;
    await sendAutoNotification({
      academyId,
      toUserList: [asTo(sender)],
      notificationType: "formDeadline",
      schoolId: board.school,
      ...notices.formFollowup({ formTitle: form.title, asked: asked.length, answered: asked.length - waiting }),
      relatedEntity: { type: "altForm", id: form._id },
    });
  } catch (err) {
    await FormReminder(academyId).updateOne({ _id: row._id }, { $set: { followupAt: row.followupAt } });
    throw err;
  }
};

/** 도래한 큐 항목 하나를 보낸다. 보낼 까닭이 없어졌으면 조용히 끝난다. */
export const sendFormNotice = ({ academyId, type, id }, dueAt) =>
  type === "formDeadline" ? sendDeadline(academyId, id, dueAt) : sendFollowup(academyId, id);
