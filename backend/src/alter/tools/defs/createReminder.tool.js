/**
 * 본인 리마인더 하나를 만든다. 확인 카드를 누른 뒤에만 저장한다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { createPersonalReminder } from "../../../services/personalPlannerWrites.js";
import { defineTool } from "../defineTool.js";
import { readReminder, sameInstant } from "../lib/savedRead.js";
import { reminderNotes } from "../lib/reminderNotes.js";
import { DATE_RE, MEMO_MAX, memoNote, seoulDateTime, seoulLabel, TIME_RE } from "../lib/wallTime.js";

const input = z
  .object({
    title: z.string().trim().min(1, "리마인더 내용이 필요합니다.").max(100, "리마인더는 100자까지입니다."),
    date: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다."),
    time: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다."),
    memo: z.string().max(MEMO_MAX, `메모는 ${MEMO_MAX}자까지입니다.`).optional(),
  })
  .strict();

const plan = ({ title, date, time, memo }, now = new Date()) => {
  const at = seoulDateTime(date, time);
  if (!at) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
  if (at.getTime() <= now.getTime()) {
    return { error: "INVALID_INPUT", summary: "이미 지난 시각에는 리마인더를 만들 수 없습니다." };
  }
  return { title, reminderTime: at, memo: memo || "", label: seoulLabel(at) };
};

const createReminder = defineTool({
  name: "create_reminder",
  label: "리마인더 추가",
  description:
    "본인에게 정한 시각에 알림을 보내는 리마인더를 추가합니다. 확인 카드를 만들고, 누르면 저장합니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    // 본인 일정만 다루므로 학생 모드에서도 쓴다.
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: [
    "알려 달라는 요청(예: 내일 8시에 출석 확인 알려 줘)은 create_reminder입니다.",
  ],
  include: () => true,
  async propose(_ctx, data) {
    const next = plan(data);
    if (next.error) return next;
    const memo = String(data.memo || "").trim();
    return {
      summary: `${next.label}에 「${next.title}」 리마인더를 추가합니다.${memoNote(data.memo)}${reminderNotes(_ctx, data.time)}`,
      // 카드의 표(#706).
      card: {
        fields: [
          { label: "구분", value: "리마인더" },
          { label: "내용", value: next.title },
          { label: "알림 시각", value: next.label },
          ...(memo ? [{ label: "메모", value: memo }] : []),
        ],
        note: reminderNotes(_ctx, data.time).trim(),
      },
    };
  },
  async commit(ctx, data) {
    const next = plan(data);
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
    const next = plan(data);
    if (next.error) return null;
    if (reminder.title !== next.title || !sameInstant(reminder.reminderTime, next.reminderTime)) {
      return { ok: false, note: "저장된 리마인더가 요청과 다릅니다." };
    }
    return { ok: true };
  },
});

export default createReminder;
