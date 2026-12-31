/**
 * 하루 정리가 읽는 원천 가운데 일정·할 일 밖의 것: 리마인더, 안 읽은 채팅, 확인 안 한 알림, 내가 받는 활동의 가까운 마감.
 *
 * 2026-12-12 하루 정리 영역 점검: get_my_day는 캘린더와 할 일만 읽어서, 교사가 아침에 실제로 챙기는
 * "오늘 걸어 둔 리마인더", "어제 온 1:1 메시지", "내일 마감인데 아직 안 낸 학생"이 정리에서 빠졌다.
 * 원천마다 화면과 같은 조건으로 읽고, 본문(메시지 글·학생 답)은 넣지 않고 누가·몇 건·언제만 넘긴다.
 * 읽기 실패는 정리 전체를 막지 않는다. 그 원천만 빠지고 unread에 이름을 남긴다.
 */

import { ChatMessage, ChatRoom, Notification, Reminder, Season } from "../../../models/index.js";
import { formTimeRows } from "./afterSchool.js";
import { clip } from "./compact.js";
import { dayLabel } from "./dayAgenda.js";
import { workdayFromRows } from "./dayModel.js";
import { projectFormStatus, readableFormPairs } from "./submissionStatus.js";
import { wallParts, wallStamp } from "./wallTime.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const OVERDUE_DAYS = 14;
const INBOX_DAYS = 3;
const ROOM_CAP = 20;
const CLOSING_CAP = 4;

const idText = (value) => (value == null ? "" : String(value));

/** "오늘 07:50"·"12월 11일(금) 17:40". 읽지 못하면 "". */
export const whenLabel = (stamp = "", today = "") => {
  const day = String(stamp || "").slice(0, 10);
  const time = String(stamp || "").slice(11, 16);
  if (!day) return "";
  return `${day === today ? "오늘" : dayLabel(day)}${time ? ` ${time}` : ""}`;
};

/**
 * 끝내지 않은 리마인더: 기간 안 것과, 지난 2주 안에 시각이 지났는데 끝내지 않은 것.
 * @returns {Promise<Array<{ title: string, at: string, day: string, overdue: boolean }>>}
 */
export const loadReminders = async (ctx, { rangeStart, rangeEnd, now }) => {
  const rows = await Reminder(ctx.academyId)
    .find({
      user: ctx.user._id,
      completed: { $ne: true },
      reminderTime: { $gte: new Date(now.getTime() - OVERDUE_DAYS * DAY_MS), $lte: rangeEnd },
    })
    .sort({ reminderTime: 1 })
    .limit(100)
    .select("title reminderTime")
    .lean();
  // 기간 앞의 것은 시각이 지나고 아직 안 끝낸 것만 남긴다(다음 주를 볼 때 그 사이 미래 리마인더는 빼기).
  // 20건은 다가오는 것부터 채운다. 오래된 것부터 자르면 지난 리마인더가 자리를 다 차지했다(#1489 재검증).
  const kept = (rows || []).filter((row) => row.reminderTime >= rangeStart || row.reminderTime < now);
  const ahead = kept.filter((row) => row.reminderTime >= now);
  const chosen = new Set([...ahead, ...kept.filter((row) => row.reminderTime < now).reverse()].slice(0, 20));
  return kept
    .filter((row) => chosen.has(row))
    .map((row) => ({
      title: clip(row.title, 60),
      at: wallStamp(row.reminderTime, false, ctx),
      day: wallParts(row.reminderTime, ctx).date,
      overdue: row.reminderTime < now,
    }));
};

/** "12월 14일(월) 08:30 성적표 출력" / 지난 것은 "(지남)". */
export const reminderLines = (reminders = [], today = "") =>
  (reminders || []).map((r) => {
    const when = whenLabel(r.at, today);
    return `${when} ${r.title}${r.overdue ? "(시각 지남, 아직 안 끝냄)" : ""}`;
  });

/**
 * 안 읽은 1:1·그룹 채팅(보드 채팅 제외, 보관한 방 제외). 화면의 채팅 목록과 같은 셈(lastReadAt 뒤 남이 보낸 글).
 * 글 내용은 넣지 않는다.
 * @returns {Promise<Array<{ from: string, kind: "direct"|"group", count: number, lastAt: string }>>}
 */
export const loadUnreadChats = async (ctx, { now }) => {
  const me = idText(ctx.user._id);
  const rooms = await ChatRoom(ctx.academyId)
    .find({
      "participants.user": ctx.user._id,
      isActive: true,
      type: { $ne: "board" },
      "lastMessage.sentAt": { $gte: new Date(now.getTime() - INBOX_DAYS * DAY_MS) },
      "lastMessage.sender": { $ne: ctx.user._id },
    })
    .sort({ "lastMessage.sentAt": -1 })
    .limit(ROOM_CAP)
    .select("type name participants lastMessage")
    .lean();
  const out = [];
  for (const room of rooms || []) {
    const mine = (room.participants || []).find((p) => idText(p.user) === me);
    if (!mine || mine.isArchived) continue;
    const query = { room: room._id, sender: { $ne: ctx.user._id }, isDeleted: false };
    if (mine.lastReadAt) query.createdAt = { $gt: mine.lastReadAt };
    const count = await ChatMessage(ctx.academyId).countDocuments(query);
    if (!count) continue;
    out.push({
      from: clip(room.type === "direct" ? room.lastMessage?.senderName : room.name || room.lastMessage?.senderName, 40) || "이름 없음",
      kind: room.type === "direct" ? "direct" : "group",
      count,
      lastAt: wallStamp(room.lastMessage?.sentAt, false, ctx),
    });
  }
  return out;
};

export const chatLines = (chats = [], today = "") =>
  (chats || []).map((c) => {
    const when = whenLabel(c.lastAt, today);
    return `${c.from}${c.kind === "group" ? " 단체방" : ""} 안 읽은 메시지 ${c.count}건${when ? `(마지막 ${when})` : ""}`;
  });

/** 할 일(결재)·리마인더·예약 알림과 겹치는 알림은 뺀다. 남은 것만 종류별로 센다. */
const NOTICE_LABEL = {
  direct: "보낸 알림",
  classInvitation: "수업 초대",
  classCancellation: "수업 취소",
  classApproval: "수업 승인",
  classApprovalCancel: "수업 승인 취소",
  newPost: "새 글",
  boardInvitation: "보드 초대",
  altFormApprovalResult: "결재 결과",
};

/**
 * 확인하지 않은 받은 알림, 최근 3일. 종류별 건수와 가장 최근 제목 하나.
 * @returns {Promise<Array<{ kind: string, label: string, count: number, latest: string }>>}
 */
export const loadUncheckedNotices = async (ctx, { now }) => {
  const rows = await Notification(ctx.academyId)
    .find({
      user: ctx.user._id,
      type: "received",
      checked: { $ne: true },
      notificationType: { $in: Object.keys(NOTICE_LABEL) },
      createdAt: { $gte: new Date(now.getTime() - INBOX_DAYS * DAY_MS) },
    })
    .sort({ createdAt: -1 })
    .limit(40)
    .select("notificationType title")
    .lean();
  const groups = new Map();
  for (const row of rows || []) {
    const kind = row.notificationType || "direct";
    const group = groups.get(kind) || { kind, label: NOTICE_LABEL[kind] || "알림", count: 0, latest: clip(row.title, 40) };
    group.count += 1;
    groups.set(kind, group);
  }
  return [...groups.values()];
};

export const noticeLines = (notices = []) =>
  (notices || []).map((n) => `확인 안 한 ${n.label} ${n.count}건${n.latest ? `(최근: 「${n.latest}」)` : ""}`);

/** 활동의 마감. 양식은 settings.closeAt에 둔다(예전 코드가 form.closeAt만 읽어 마감이 하루 정리에 한 번도 안 나왔다). */
const closeAtOf = (form) => form?.settings?.closeAt ?? form?.closeAt ?? null;

/**
 * 학교 관리자 권한을 뗀 나. 관리자는 학교의 모든 활동을 볼 수 있지만, 그 활동의 마감이 모두 관리자의 할 일은 아니다.
 * 수업을 맡은 관리자의 하루 정리와 할 일에 다른 교사의 「1학년 국어」 과제 미제출이 섞여 나왔다(2026-12-31 비교 측정).
 */
export const asPlainMember = (user) => {
  const own = user?.toObject?.() || user || {};
  return { ...own, auth: "member", schools: (own.schools || []).map((row) => ({ ...row, schoolAuth: "member" })) };
};

/**
 * 내가 맡은(만들었거나 맡은 보드의) 활동 가운데 기간 안에 마감하는 것과 그 제출 현황(최대 4개, 마감 빠른 순).
 * 아직 비공개(isDraft)거나 받을 사람이 0명인 활동도 넣는다. 마감 전에 공개·명단을 챙겨야 하는 일이다
 * (2026-12-17 하루 정리 측정: 비공개 초안 「탐구 보고서」 17:00 마감이 하루 정리에 없음).
 * 학생 이름은 넣지 않는다(이름은 get_form_submission_status가 준다).
 * @returns {Promise<Array<{ title: string, board: string, closeDay: string, closeTime: string, total: number, missing: number, draft?: boolean }>>}
 */
export const loadClosingActivities = async (ctx, { rangeStart, rangeEnd }) => {
  const { visible } = await readableFormPairs({
    academyId: ctx.academyId,
    user: asPlainMember(ctx.user),
    schoolId: ctx.school._id,
    includeDrafts: true,
  });
  const closing = (visible || [])
    .filter(({ form }) => closeAtOf(form) && new Date(closeAtOf(form)) >= rangeStart && new Date(closeAtOf(form)) <= rangeEnd)
    .sort((a, b) => new Date(closeAtOf(a.form)) - new Date(closeAtOf(b.form)))
    .slice(0, CLOSING_CAP);
  const out = [];
  for (const { form, board } of closing) {
    const draft = form.isDraft === true;
    const status = draft ? null : await projectFormStatus(ctx.academyId, form, board, ctx);
    const stamp = wallStamp(closeAtOf(form), false, ctx);
    out.push({
      title: clip(form.title, 60),
      board: clip(board.name, 40),
      closeDay: stamp.slice(0, 10),
      closeTime: stamp.slice(11, 16),
      total: status?.total || 0,
      missing: status?.missingCount || 0,
      ...(draft ? { draft: true } : {}),
    });
  }
  return out;
};

const closingState = (r) => {
  if (r.draft) return "아직 비공개(학생에게 안 보임), 마감 전에 공개할지 정하기";
  if (!r.total) return "받을 사람 0명(명단 확인)";
  return r.missing ? `${r.total}명 중 ${r.missing}명 아직 안 냄` : `${r.total}명 모두 냄`;
};

export const closingLines = (rows = [], today = "") =>
  (rows || []).map((r) => {
    const past = r.closeDay < today; // 지난 마감에 「마감 전에 정하기」를 권하지 않는다(db42·day42)
    const state = !past ? closingState(r) : r.draft ? "비공개인 채로 지남" : r.total ? closingState(r) : "받을 사람 0명";
    return `「${r.title}」(${r.board}) ${whenLabel(`${r.closeDay} ${r.closeTime}`, today)} ${past ? "이미 마감됨" : "마감"}, ${state}`;
  }); // 「마감 전 확인:」 뒤에 또 콜론이 오지 않게(#1906)

/**
 * 원천을 한꺼번에 읽는다. 하나가 실패해도 나머지는 쓰고, 실패한 원천 이름을 unread에 남긴다.
 * 받은 것(채팅·알림)은 오늘을 볼 때만 읽는다. 학생은 활동 마감(교사 범위)을 읽지 않는다.
 * ctx.deps로 시험 대역을 넣을 수 있다.
 */
export const loadDayExtras = async (ctx, { rangeStart, rangeEnd, closingEnd, now, inbox = true, student = false }) => {
  const deps = ctx.deps || {};
  const jobs = {
    reminders: () => (deps.loadReminders || loadReminders)(ctx, { rangeStart, rangeEnd, now }),
    ...(inbox
      ? {
          chats: () => (deps.loadUnreadChats || loadUnreadChats)(ctx, { now }),
          notices: () => (deps.loadUncheckedNotices || loadUncheckedNotices)(ctx, { now }),
        }
      : {}),
    ...(student
      ? {}
      : {
          closing: () =>
            (deps.loadClosingActivities || loadClosingActivities)(ctx, { rangeStart, rangeEnd: closingEnd || rangeEnd }),
        }),
  };
  const keys = Object.keys(jobs);
  const settled = await Promise.allSettled(keys.map((key) => jobs[key]()));
  const out = { reminders: [], chats: [], notices: [], closing: [], unread: [] };
  settled.forEach((result, i) => {
    if (result.status === "fulfilled") out[keys[i]] = result.value || [];
    else out.unread.push(keys[i]);
  });
  return out;
};

/** 학기 시간표 양식에서 정규 일과(빈 시간 계산의 테두리). 양식이 없거나 교시 행이 없으면 null. */
export const loadWorkday = async (ctx) => {
  const seasonId = ctx.seasonId || ctx.season?._id;
  if (!ctx.academyId || !seasonId) return null;
  const season = await Season(ctx.academyId).findById(seasonId).select("formTimetable").lean();
  return workdayFromRows(formTimeRows(season?.formTimetable?.data || []));
};
