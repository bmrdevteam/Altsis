/**
 * 본인 리마인더 하나를 만든다. 확인 카드를 누른 뒤에만 저장한다.
 */

import { tableOnlyRefusal } from "../../core/tableAsk.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { createPersonalReminder } from "../../../services/personalPlannerWrites.js";
import { listOpenReminders } from "../../../services/personalReminders.js";
import { defineTool } from "../defineTool.js";
import { readReminder, sameInstant } from "../lib/savedRead.js";
import { reminderNotes } from "../lib/reminderNotes.js";
import { DATE_RE, MEMO_MAX, memoNote, wallDateTime, wallLabel, TIME_RE } from "../lib/wallTime.js";
import { say, sayAs, sayField, sayJoin, sayValueAs } from "../../core/say.js";

const input = z
  .object({
    title: z.string().trim().min(1, "리마인더 내용이 필요합니다.").max(100, "리마인더는 100자까지입니다."),
    date: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다.").optional().describe("말하지 않았으면 비움"),
    time: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다."),
    memo: z.string().max(MEMO_MAX, `메모는 ${MEMO_MAX}자까지입니다.`).optional(),
  })
  .strict();

// 날짜 칸이 꼭 필요하면 모델이 「내일 오전 9시」를 지어 채웠다(#2851). 비울 수 있게 하고, 비었으면 묻는다.
const ASK_DATE = "언제 알릴지 정해지지 않아 카드를 만들지 않았습니다. 날짜를 짐작하지 말고 ask_user로 언제 알릴지 물으세요(내일 아침·이번 금요일처럼 고를 수 있게).";

const plan = ({ title, date, time, memo }, zone, now = new Date()) => {
  if (!date) return { error: "NEED_DATE", summary: ASK_DATE };
  const at = wallDateTime(date, time, zone);
  if (!at) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
  if (at.getTime() <= now.getTime()) {
    return { error: "INVALID_INPUT", summary: "이미 지난 시각에는 리마인더를 만들 수 없습니다." };
  }
  return { title, reminderTime: at, memo: memo || "", label: wallLabel(at, zone) };
};

/**
 * 같은 내용의 끝내지 않은 리마인더가 있으면 그 사실. "시각을 바꿔 줘"가 같은 제목 새 리마인더로 쌓였다(#1224).
 * 새로 만들지 막지는 않는다(같은 일을 두 번 알리고 싶을 수 있다). 카드와 모델이 둘 다 본다.
 */
const sameTitleNote = async (ctx, title) => {
  try {
    const open = await (ctx.deps?.listOpenReminders || listOpenReminders)(ctx.academyId, ctx.user);
    const twins = (open || []).filter((row) => String(row.title).trim() === title);
    if (!twins.length) return null;
    const have = `같은 내용의 리마인더가 이미 있습니다(${twins.slice(0, 3).map((row) => wallLabel(row.reminderTime, ctx)).join(", ")}).`;
    return { model: `${have} 그 시각을 바꾸려는 것이면 새로 만들지 말고 manage_reminder로 고치세요.`, card: sayAs(`${have} 그 시각을 바꾸려면 카드를 취소하고 "그 리마인더 시각을 바꿔 줘"라고 말해 주세요.`, twins.length > 1 ? "say.note.reminderTwins" : "say.note.reminderTwin", { at: new Date(twins[0].reminderTime).toJSON() || "", ...(twins.length > 1 ? { n: twins.length } : {}) }).text };
  } catch {
    return null;
  }
};

const createReminder = defineTool({
  name: "create_reminder", mcp: "off",
  label: "리마인더 추가",
  description:
    "본인에게 정한 시각에 알림을 보내는 리마인더를 추가합니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "reminders",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    // 본인 일정만 다루므로 학생 모드에서도 쓴다.
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: ["새로 알려 달라면 create_reminder."],
  include: () => true,
  async propose(ctx, data) {
    const tableOnly = tableOnlyRefusal(ctx.taskRequest || ctx.userMessage || ctx.message);
    if (tableOnly) return tableOnly;
    const next = plan(data, ctx);
    if (next.error) return next;
    const memo = String(data.memo || "").trim();
    const twin = await sameTitleNote(ctx, next.title);
    return {
      summary: `${next.label}에 「${next.title}」 리마인더를 추가합니다.${memoNote(data.memo)}${reminderNotes(ctx, data.time)}`,
      // followUp은 모델에게만 간다(카드에는 사람 말인 twin.card를 싣는다).
      ...(twin ? { followUp: twin.model } : {}),
      // 카드의 표(#706).
      card: {
        fields: [
          sayField("구분", say("say.value.reminder")),
          { label: "내용", value: next.title },
          sayField("알림 시각", sayValueAs(next.label, "say.value.at", { at: next.reminderTime.toISOString() })),
          ...(memo ? [{ label: "메모", value: memo }] : []),
        ],
        note: sayJoin([reminderNotes(ctx, data.time).trim(), twin?.card].filter(Boolean), " "),
      },
    };
  },
  async commit(ctx, data) {
    const next = plan(data, ctx);
    if (next.error) throw new AlterError("INVALID_INPUT", 400, next.summary);
    const reminder = await createPersonalReminder({
      academyId: ctx.academyId,
      user: ctx.user,
      title: next.title,
      reminderTime: next.reminderTime,
      memo: next.memo,
    });
    const where = reminderNotes(ctx, data.time) ? " 캘린더의 리마인더 목록과 알림 화면에서 볼 수 있습니다." : "";
    const id = String(reminder?._id || "");
    return { summary: `${next.label}에 「${next.title}」 리마인더를 추가했습니다.${where}`, ...(id ? { saved: { kind: "reminder", id } } : {}) };
  },
  // 저장 뒤 다시 읽기(#879): 만든 리마인더가 있고 제목과 시각이 요청대로인지.
  async verify(ctx, data, done) {
    const reminder = await readReminder(ctx.academyId, done?.saved?.id);
    if (!reminder) return { ok: false, note: "만든 리마인더가 목록에 없습니다." };
    const next = plan(data, ctx);
    if (next.error) return null;
    if (reminder.title !== next.title || !sameInstant(reminder.reminderTime, next.reminderTime)) {
      return { ok: false, note: "저장된 리마인더가 요청과 다릅니다." };
    }
    return { ok: true };
  },
});

export default createReminder;
